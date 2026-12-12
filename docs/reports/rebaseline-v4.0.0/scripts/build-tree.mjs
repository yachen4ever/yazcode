// 确定性重基线（dry-run）：结果树 = 上游 v4.0.0 树 − 排除项 + 本仓 delta。
// 只在隔离仓（scratch clone）里写对象，不触碰 /Users/yachen/Code/yazcode。
// 用法：node build-tree.mjs <scratchRepo> <outdir> [--rtl=drop|keep]
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const [scratch, outdir] = process.argv.slice(2);
const RTL = (process.argv.find((a) => a.startsWith("--rtl=")) ?? "--rtl=drop").split("=")[1];
const U10 = "a4b4445141eb7d3b3e99eada9292775383bfc44e";
const rows = JSON.parse(fs.readFileSync(path.join(outdir, "ours.json"), "utf8"));
const uponly = JSON.parse(fs.readFileSync(path.join(outdir, "uponly.json"), "utf8"));
const mergeRes = new Map(
  JSON.parse(fs.readFileSync(path.join(outdir, "merge-provenance.json"), "utf8")).map((m) => [
    m.p,
    m,
  ]),
);
const blameHunks = new Map();
for (const h of JSON.parse(fs.readFileSync(path.join(outdir, "blame-hunks.json"), "utf8"))) {
  if (!blameHunks.has(h.p)) blameHunks.set(h.p, []);
  blameHunks.get(h.p).push(h);
}
const work = fs.mkdtempSync("/tmp/yaz-rebase-");
const indexPath = path.join(work, "index");
const env = { ...process.env, GIT_INDEX_FILE: indexPath };
const git = (args, input) => {
  const r = spawnSync("git", ["-C", scratch, ...args], { env, input, maxBuffer: 1 << 30 });
  if (r.status !== 0)
    throw new Error(`git ${args.join(" ")} failed: ${r.stderr.toString().slice(0, 400)}`);
  return r.stdout.toString("utf8");
};

// ---------- 规则 ----------
const MECH = new Set([
  "RTL-逻辑属性改名",
  "fa-IR 语言包",
  "格式化(oxfmt)",
  "发版/文档/台账杂务",
  "（未提交/空白）",
]);
const OFFICIAL = new Set(["遥测剥离", "去购买/分享/官方入口", "官方服务开关", "自动更新改源"]);
const TELE_LINE =
  /armsRum|ArmsRum|ARMS|@arms\/rum|arms_env|armsEnv|[Tt]elemetry|otlp|Otlp|OTLP|\bTtft\b|\bTTFT\b|userActionTrace|UserActionTrace|rendererActionTrace|RendererActionTrace|ResourceTelemetry|crashCapture|CrashCapture|remoteUsageTelemetry|codingPlanFunnel|armsCustomEvent|ArmsCustomEvent|telemetryCore|purchase|Purchase|pricing|Pricing|paywall|upgradeDialog|CodingPlan|codingPlan|oauth|OAuth|\blogin\b|Login|signIn|conversationShare|ConversationShare|shareLink|marketplace|Marketplace|pluginStore|PluginStore/;
const inert = (l) =>
  l.trim() === "" || /^[{}()\[\];,]*$/.test(l.trim()) || /^\s*(\/\/|\*|\/\*)/.test(l);
const officialish = (lines) => lines.every((l) => inert(l) || TELE_LINE.test(l));
// RTL codemod（从 fcf05d923 学到的 token 映射）
const rtlCodemod = (s) =>
  s
    .replace(/(?<![\w-])text-left(?![\w-])/g, "text-start")
    .replace(/(?<![\w-])text-right(?![\w-])/g, "text-end")
    .replace(/(?<![\w-])(-?)([a-z0-9]+:)*ml-/g, "$1$2ms-")
    .replace(/(?<![\w-])(-?)([a-z0-9]+:)*mr-/g, "$1$2me-")
    .replace(/(?<![\w-])(-?)([a-z0-9]+:)*pl-/g, "$1$2ps-")
    .replace(/(?<![\w-])(-?)([a-z0-9]+:)*pr-/g, "$1$2pe-")
    .replace(/(?<![\w-])border-l(?![\w-])/g, "border-s")
    .replace(/(?<![\w-])border-r(?![\w-])/g, "border-e")
    .replace(/(?<![\w-])(-?)([a-z0-9]+:\+?)?left-(?=[\d\[])/g, "$1$2start-")
    .replace(/(?<![\w-])(-?)([a-z0-9]+:\+?)?right-(?=[\d\[])/g, "$1$2end-");

function parseHunks(text) {
  const lines = text.split("\n");
  const out = []; // {pre: string[]} 然后 hunks
  const segs = [];
  let cur = null,
    state = null,
    pre = [];
  for (const line of lines) {
    if (line.startsWith("<<<<<<< ") && !cur) {
      cur = { ours: [], base: [], theirs: [] };
      state = "ours";
      continue;
    }
    if (line.startsWith("||||||| ") && cur && state === "ours") {
      state = "base";
      continue;
    }
    if (line === "=======" && cur && state === "base") {
      state = "theirs";
      continue;
    }
    if (line.startsWith(">>>>>>> ") && cur && state === "theirs") {
      segs.push({ pre, h: cur });
      pre = [];
      cur = null;
      state = null;
      continue;
    }
    if (cur) cur[state].push(line);
    else pre.push(line);
  }
  segs.push({ pre, h: null });
  return segs;
}

const stats = { hunks: 0, byRule: {}, residualHunks: 0, residualFiles: 0 };
const bump = (k) => (stats.byRule[k] = (stats.byRule[k] ?? 0) + 1);
const residual = []; // {p, n, fams}
const generatedFiles = [];
let lastGenerated = null;

const GENERATED =
  /^(pnpm-lock\.yaml|THIRD-PARTY-NOTICES\.md|third-party\/.*|LICENSE.*|NOTICE.*|\.architecture-baseline\.json)$/;
function resolveFile(p, text) {
  const segs = parseHunks(text);
  const attrib = blameHunks.get(p) ?? [];
  let hi = 0,
    manual = 0;
  const manualFams = new Set();
  const outLines = [];
  for (const seg of segs) {
    outLines.push(...seg.pre);
    if (!seg.h) continue;
    const h = seg.h;
    const a = attrib[hi++] ?? { fams: [] };
    stats.hunks++;
    const fams = (a.fams ?? []).filter((x) => !x.startsWith("BASE("));
    const nonMech = fams.filter((x) => !MECH.has(x));
    let pick = null,
      rule = null;
    const extraTheirs = h.theirs.filter((l) => !h.ours.includes(l));
    if (h.ours.length === 0) {
      if (officialish(h.theirs)) {
        pick = h.ours;
        rule = "R-delete 本仓整删·上游段属遥测/官方服务";
      }
    } else if (nonMech.length === 0) {
      if (RTL === "keep" && fams.some((x) => x === "RTL-逻辑属性改名")) {
        pick = h.theirs.map(rtlCodemod);
        rule = "R-rtl 上游段套逻辑属性 codemod";
      } else {
        pick = h.theirs;
        rule =
          RTL === "keep"
            ? "R-take-upstream(本仓侧仅格式/杂务)"
            : "R-rtl-drop 本仓侧仅 RTL/格式/杂务 → 取上游";
      }
    } else if (
      nonMech.every((x) => OFFICIAL.has(x)) ||
      (nonMech.every((x) => OFFICIAL.has(x) || x === "换牌/改名/环境变量") &&
        !nonMech.every((x) => x === "换牌/改名/环境变量"))
    ) {
      if (extraTheirs.every((l) => inert(l) || TELE_LINE.test(l))) {
        pick = h.ours;
        rule = "R-strip 遥测/官方服务族 → 保持本仓剥离";
      }
    }
    if (GENERATED.test(p)) {
      const g = "__generated__";
      bump(g);
      if (g !== lastGenerated) {
        generatedFiles.push(p);
        lastGenerated = g;
      }
      outLines.push(...h.theirs);
      continue;
    }
    if (pick) {
      bump(rule);
      outLines.push(...pick);
    } else {
      manual++;
      for (const f of nonMech) manualFams.add(f);
      if (nonMech.length === 0) manualFams.add("(无归属)");
      outLines.push(
        "<<<<<<< ours",
        ...h.ours,
        "||||||| base",
        ...h.base,
        "=======",
        ...h.theirs,
        ">>>>>>> upstream",
      );
    }
  }
  lastGenerated = null;
  if (manual) {
    stats.residualHunks += manual;
    stats.residualFiles++;
    residual.push({ p, n: manual, fams: [...manualFams] });
  }
  return outLines.join("\n");
}

// ---------- 1. 以上游树为底 ----------
git(["read-tree", U10]);
const ZERO = "0".repeat(40);
const u10tree = new Map();
for (const e of git(["ls-tree", "-r", "-z", U10]).split("\0")) {
  if (!e) continue;
  const t = e.indexOf("\t");
  const [mode, , sha] = e.slice(0, t).split(" ");
  u10tree.set(e.slice(t + 1), { mode, sha });
}

// ---------- 2. 排除项 ----------
const removed = [];
const DROP = new Set(
  fs.existsSync(path.join(outdir, "drop-paths.txt"))
    ? fs.readFileSync(path.join(outdir, "drop-paths.txt"), "utf8").split("\n").filter(Boolean)
    : [],
);
const isDoc = (p) => /^docs\//.test(p);
const telName =
  /[Tt]elemetry|arms|Arms|otlp|Otlp|[Tt]tft|[Cc]rash|rendererActionTrace|userActionTrace|ResourceTelemetry|processResource|remoteUsage/;
for (const r of uponly) {
  if (r.cls === "DELETED_BY_US") {
    removed.push([r.p, "本仓已删（遥测/购买/分享）"]);
    continue;
  }
  if (isDoc(r.p)) {
    removed.push([r.p, "上游开发文档 docs/"]);
    continue;
  }
  if (/^packages\/android\//.test(r.p)) {
    removed.push([r.p, "Android 不发行"]);
    continue;
  }
  if (r.p === "package-lock.json") {
    removed.push([r.p, "npm 锁文件"]);
    continue;
  }
  const name = r.p.split("/").pop();
  if (
    /(^|\/)[^/]*([Tt]elemetry|ARMS|Arms|arms[A-Z]|otlp|Otlp|[Tt]tft|ResourceTelemetry|CrashCapture|crash-capture|rendererActionTrace|userActionTrace|ActionTrace|remoteUsage)[^/]*\.[tjmxc]+$|\/(telemetry|local-ttft|conversation-telemetry)\//.test(
      r.p,
    )
  ) {
    removed.push([r.p, "遥测模块（路径级初筛，含其测试）"]);
    continue;
  }
  if (DROP.has(r.p)) {
    removed.push([r.p, "退役特性独有文件（AstrBot / fa-IR 语言包）"]);
    continue;
  }
}

// ---------- 3. 本仓 delta ----------
const newBlobs = []; // {file, mode, path}
const tmpDir = path.join(work, "files");
fs.mkdirSync(tmpDir);
let n = 0,
  keptOurs = 0,
  cleanMerged = 0,
  conflicted = 0,
  flags = { keepButUpstreamRemoved: 0 };
for (const r of rows) {
  if (r.cls === "SAME_V4") {
    if (u10tree.get(r.p)?.sha !== r.ours) throw new Error("SAME_V4 mismatch " + r.p);
    continue;
  }
  if (r.cls === "UPSTREAM_BLOB") {
    if (!u10tree.has(r.p)) throw new Error("UPSTREAM_BLOB not in U10 " + r.p);
    continue;
  }
  if (r.cls === "UPSTREAM_BLOB_REMOVED_UPSTREAM") continue; // 跟上游删除
  if (DROP.has(r.p)) {
    removed.push([r.p, "退役特性独有文件（AstrBot / fa-IR 语言包）"]);
    continue;
  }
  if (r.cls === "OURS_ONLY_NEVER_UPSTREAM") {
    newBlobs.push({ sha: r.ours, mode: r.mode, path: r.p });
    continue;
  }
  // LOCAL_DELTA
  const m = mergeRes.get(r.p);
  if (!m) {
    // 上游自基线未改，或上游已删该文件
    newBlobs.push({ sha: r.ours, mode: r.mode, path: r.path ?? r.p });
    keptOurs++;
    if (!r.inU10) flags.keepButUpstreamRemoved++;
    continue;
  }
  const safe = r.p.replaceAll("/", "__");
  if (m.conflicts === 0) {
    const src = path.join(outdir, "merge-provenance", "clean", safe);
    const f = path.join(tmpDir, `${n++}.txt`);
    fs.copyFileSync(src, f);
    newBlobs.push({ file: f, mode: r.mode, path: r.p });
    cleanMerged++;
  } else {
    const src = path.join(outdir, "merge-provenance", "conflict", safe);
    const f = path.join(tmpDir, `${n++}.txt`);
    fs.writeFileSync(f, resolveFile(r.p, fs.readFileSync(src, "utf8")));
    newBlobs.push({ file: f, mode: r.mode, path: r.p });
    conflicted++;
  }
}
// 批量入库
const shaByFile = new Map();
const withFiles = newBlobs.filter((b) => b.file);
if (withFiles.length) {
  const out = git(
    ["hash-object", "-w", "--stdin-paths"],
    withFiles.map((b) => b.file).join("\n") + "\n",
  );
  out
    .trim()
    .split("\n")
    .forEach((sha, i) => shaByFile.set(withFiles[i].file, sha));
}
// index-info（-z：mode SP sha TAB path NUL）
let info = "";
for (const b of newBlobs) {
  const sha = b.sha ?? shaByFile.get(b.file);
  info += `${b.mode} ${sha}\t${b.path}\0`;
}
for (const [p] of removed) info += `0 ${ZERO}\t${p}\0`;
git(["update-index", "-z", "--index-info"], info);
const tree = git(["write-tree"]).trim();

// ---------- 4. 对账 ----------
const status = git(["diff", "--name-status", "-z", U10, tree]).split("\0").filter(Boolean);
const st = [];
for (let i = 0; i < status.length; i++) {
  const s = status[i];
  if (/^[RC]\d*$/.test(s)) {
    st.push([s[0], status[i + 2]]);
    i += 2;
  } else {
    st.push([s, status[i + 1]]);
    i += 1;
  }
}
const cnt = (arr, f) => {
  const m = new Map();
  for (const x of arr) {
    const k = f(x);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const total = git(["ls-tree", "-r", "--name-only", tree]).split("\n").filter(Boolean).length;
console.log(
  JSON.stringify(
    {
      tree,
      totalFiles: total,
      removedByPolicy: cnt(removed, ([, why]) => why),
      removedTotal: removed.length,
      keptOursUnchanged: keptOurs,
      cleanMerged,
      conflictedFilesIn: conflicted,
      flags,
    },
    null,
    2,
  ),
);
console.log("\n== 相对上游 v4.0.0 树的差异（这就是重基线后的本仓 delta）");
for (const [k, v] of cnt(st, (x) => x[0])) console.log(String(v).padStart(7), k);
console.log("\n== 按目录（M/D/A）");
for (const [k, v] of cnt(st, ([s, p]) => `${s} ${p.split("/").slice(0, 2).join("/")}`).slice(0, 30))
  console.log(String(v).padStart(7), k);
console.log("\n== 冲突块规则命中");
for (const [k, v] of Object.entries(stats.byRule).sort((a, b) => b[1] - a[1]))
  console.log(String(v).padStart(7), k);
console.log(`\n规则后残差: ${stats.residualHunks} 块 / ${stats.residualFiles} 文件`);
for (const [k, v] of cnt(
  residual.flatMap((r) => r.fams.map((f) => f)),
  (x) => x,
).slice(0, 30))
  console.log(String(v).padStart(7), "文件含族: " + k);
fs.writeFileSync(path.join(outdir, `residual-${RTL}.json`), JSON.stringify(residual));
fs.writeFileSync(
  path.join(outdir, `removed-${RTL}.txt`),
  removed.map(([p, w]) => `${w}\t${p}`).join("\n") + "\n",
);
fs.writeFileSync(path.join(outdir, `tree-${RTL}.sha`), tree + "\n");
fs.rmSync(tmpDir, { recursive: true, force: true });
