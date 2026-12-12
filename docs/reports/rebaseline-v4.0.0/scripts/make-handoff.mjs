// 生成 handoff：在重基线结果树里加入清单文件，落成双亲 merge 提交（main + 上游 v4.0.0），建 handoff 分支。
// 只在隔离仓里操作。用法：node make-handoff.mjs <scratchRepo> <outdir> <branch>
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const [scratch, outdir, branch] = process.argv.slice(2);
const work = fs.mkdtempSync("/tmp/yaz-handoff-");
const gitEnv = { ...process.env, GIT_INDEX_FILE: path.join(work, "index") };
const git = (args, env = process.env, input) => {
  const r = spawnSync("git", ["-C", scratch, ...args], { env, input, maxBuffer: 1 << 30 });
  if (r.status !== 0)
    throw new Error(`git ${args.join(" ")} failed: ${r.stderr.toString().slice(0, 300)}`);
  return r.stdout.toString("utf8");
};
const U10 = "a4b4445141eb7d3b3e99eada9292775383bfc44e";
const BASE = "13c7db62b";
const tree = fs.readFileSync(path.join(outdir, "tree-drop.sha"), "utf8").trim();
const rows = JSON.parse(fs.readFileSync(path.join(outdir, "ours.json"), "utf8"));
const mergeRes = JSON.parse(fs.readFileSync(path.join(outdir, "merge-provenance.json"), "utf8"));
const residual = JSON.parse(fs.readFileSync(path.join(outdir, "residual-drop.json"), "utf8"));
const hunks = JSON.parse(fs.readFileSync(path.join(outdir, "blame-hunks.json"), "utf8"));
const undo = JSON.parse(fs.readFileSync(path.join(outdir, "undo.json"), "utf8"));
const removed = fs
  .readFileSync(path.join(outdir, "removed-drop.txt"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => {
    const t = l.indexOf("\t");
    return { why: l.slice(0, t), path: l.slice(t + 1) };
  });
const dir2 = (p) => p.split("/").slice(0, 2).join("/");
const groupCount = (arr, f) => {
  const m = {};
  for (const x of arr) {
    const k = f(x);
    m[k] = (m[k] ?? 0) + 1;
  }
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
};

const residualMap = new Map(residual.map((r) => [r.p, r]));
const manifest = {
  generatedAt: new Date().toISOString(),
  base: {
    ours: BASE,
    upstream: U10,
    upstreamVersion: "zai-org/ZCode v4.0.0 (a4b444514)",
    retiredCommits: undo.commits,
    retiredFiles: fs
      .readFileSync(path.join(outdir, "drop-paths.txt"), "utf8")
      .split("\n")
      .filter(Boolean),
  },
  note: "机械阶段产物，勿合并。带冲突标记的文件见 residual；标记格式：<<<<<<< ours / ||||||| base / ======= / >>>>>>> upstream（diff3）。",
  summary: {
    oursFiles: rows.length,
    oursByClass: Object.fromEntries(groupCount(rows, (r) => r.cls)),
    needMerge: mergeRes.length,
    autoMergedClean: mergeRes.filter((m) => m.conflicts === 0).length,
    conflictedFiles: residual.length,
    residualHunks: residual.reduce((s, r) => s + r.n, 0),
    removedByPolicy: groupCount(removed, (r) => r.why),
  },
  residual: residual.map((r) => ({
    path: r.p,
    dir: dir2(r.p),
    hunks: r.n,
    families: r.fams,
    hunkDetail: (hunks.filter((h) => h.p === r.p) ?? []).map((h) => ({
      families: h.fams,
      ours: h.oursLines,
      base: h.baseLines,
      upstream: h.theirsLines,
      oursEmpty: h.oursLines === 0,
    })),
  })),
  generated_doNotMerge: [
    "pnpm-lock.yaml",
    "THIRD-PARTY-NOTICES.md",
    "third-party/inventory.json",
    "third-party/npm-overrides.json",
    "third-party/upstream/*",
    "LICENSE",
    "LICENSE-APACHE",
    "NOTICE.md",
    "NOTICE.zh-CN.md",
    ".architecture-baseline.json",
  ],
  autoMerged_reviewSample: mergeRes.filter((m) => m.conflicts === 0).map((m) => m.p),
  keepOurs_upstreamUnchanged: rows
    .filter((r) => r.cls === "LOCAL_DELTA" && !r.upChanged)
    .map((r) => r.p),
  upstreamRemoved_withLocalDelta: rows
    .filter((r) => r.cls === "LOCAL_DELTA" && !r.inU10)
    .map((r) => r.p),
  upstreamRemoved_pureUpstream: rows
    .filter((r) => r.cls === "UPSTREAM_BLOB_REMOVED_UPSTREAM")
    .map((r) => r.p),
  ourAdditions: rows.filter((r) => r.cls === "OURS_ONLY_NEVER_UPSTREAM").map((r) => r.p),
  undoManual: Object.entries(undo.files)
    .filter(([, v]) => v.status === "manual")
    .map(([p, v]) => ({ path: p, notes: v.notes })),
  removedByPolicy: removed,
};
const readme = `# 上游 v4.0.0 重基线——机械阶段清单（WIP，勿合并）

结果树 = 上游 zai-org/ZCode v4.0.0（a4b444514）− 排除项 + 本仓 delta（已撤销 4 个退役提交：fa-IR 语言包、RTL 支持、RTL follow-ups、AstrBot 桥接）。
完整数据见同目录 inventory.json。

| 类别 | 数量 | 要做什么 |
| --- | --- | --- |
| residual（带冲突标记） | ${manifest.summary.conflictedFiles} 文件 / ${manifest.summary.residualHunks} 块 | 逐块裁决 |
| autoMerged（三方合并自动干净） | ${manifest.summary.autoMergedClean} 文件 | 抽查，重点看 OV / 探针 / Provider 挂接点 |
| keepOurs（上游自基线未改，保留本仓版） | ${manifest.keepOurs_upstreamUnchanged.length} 文件 | 无需动，过门禁时再看 |
| upstreamRemoved_withLocalDelta（上游已删、本仓有改动） | ${manifest.upstreamRemoved_withLocalDelta.length} 文件 | 逐个裁决：移植到新位置或随上游删 |
| ourAdditions（本仓独有文件） | ${manifest.ourAdditions.length} 文件 | 其中被上游原生实现取代的要删 |
| removedByPolicy（已排除） | ${removed.length} 路径 | 复核排除规则，尤其是遥测路径级初筛 |

生成物（锁文件、许可台账）不合并，重生成：${manifest.generated_doNotMerge.join("、")}。
`;
const tmp = path.join(work, "m");
fs.mkdirSync(tmp, { recursive: true });
fs.writeFileSync(path.join(tmp, "inventory.json"), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(tmp, "README.md"), readme);
const shaInv = git(
  ["hash-object", "-w", "--stdin-paths"],
  process.env,
  [path.join(tmp, "inventory.json"), path.join(tmp, "README.md")].join("\n") + "\n",
)
  .trim()
  .split("\n");
git(["read-tree", tree], gitEnv);
git(
  ["update-index", "-z", "--index-info"],
  gitEnv,
  `100644 ${shaInv[0]}\tdocs/reports/rebaseline-v4.0.0/inventory.json\0` +
    `100644 ${shaInv[1]}\tdocs/reports/rebaseline-v4.0.0/README.md\0`,
);
const tree2 = git(["write-tree"], gitEnv).trim();
const commit = git(
  [
    "commit-tree",
    tree2,
    "-p",
    BASE,
    "-p",
    U10,
    "-m",
    [
      "wip(rebaseline): 上游 v4.0.0 确定性重基线——机械阶段（未完成，勿合并）",
      "",
      "结果树 = 上游 v4.0.0 树 − 排除项 + 本仓 delta；本仓 delta 以每个文件的真实上游基线做三方合并。",
      "已撤销继承特性：fa-IR 语言包、RTL 支持、AstrBot 桥接（用户 2026-12-12 裁定退役）。",
      `待处理：${manifest.summary.conflictedFiles} 文件 / ${manifest.summary.residualHunks} 冲突块；清单见 docs/reports/rebaseline-v4.0.0/。`,
    ].join("\n"),
  ],
  {
    ...process.env,
    GIT_AUTHOR_NAME: git(["config", "user.name"]).trim(),
    GIT_AUTHOR_EMAIL: git(["config", "user.email"]).trim(),
  },
);
git(["update-ref", `refs/heads/${branch}`, commit.trim()]);
console.log(
  JSON.stringify(
    { branch, commit: commit.trim(), tree: tree2, summary: manifest.summary, invSha: shaInv },
    null,
    1,
  ),
);
fs.rmSync(work, { recursive: true, force: true });
