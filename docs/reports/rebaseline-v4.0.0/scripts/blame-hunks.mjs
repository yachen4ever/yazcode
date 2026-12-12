// 用 git blame 把每个冲突块「本仓侧的行」归因到引入它的本仓提交，再按提交族归类。
// 目的：把冲突拆成「可由确定性规则重放的历史提交」（RTL 逻辑属性改名 / 遥测剥离 / 换牌）与「真正的特性补丁」。
// 用法：node blame-hunks.mjs <repo> <outdir>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [repo, outdir] = process.argv.slice(2);
const OURS = process.env.OURS ?? "main";
const XSHA = fs.existsSync(path.join(outdir, "undo-commit.sha"))
  ? fs.readFileSync(path.join(outdir, "undo-commit.sha"), "utf8").trim()
  : null;
const dir = path.join(outdir, "merge-provenance", "conflict");
const results = JSON.parse(fs.readFileSync(path.join(outdir, "merge-provenance.json"), "utf8"));
const rows = new Map(
  JSON.parse(fs.readFileSync(path.join(outdir, "ours.json"), "utf8")).map((r) => [r.p, r]),
);

const ZERO = "0".repeat(40);
// 提交族
const FAM = [
  ["RTL-逻辑属性改名", [/^fcf05d923/, /^ec8ac2cb9/, /RTL support|RTL migration|logical layout/]],
  ["fa-IR 语言包", [/^91e53e75e/, /Persian \(fa-IR\)|fa-IR locale|三语/]],
  ["遥测剥离", [/^9336fe5e3/, /telemetry|遥测/]],
  [
    "去购买/分享/官方入口",
    [
      /^2056d5b9e/,
      /^4772e776d/,
      /^cfedb0c2/,
      /^c2cab580/,
      /purchase|official links|retire sharing|audit-brand|official UI paths|plugin-store|marketplace/,
    ],
  ],
  ["官方服务开关", [/official-service|official services/]],
  ["自动更新改源", [/^17c77f0e/, /auto-update|manifestUpdate|electron-updater|autoUpdater/]],
  [
    "换牌/改名/环境变量",
    [
      /更名为|更名|环境变量改名|用户可见命名|rebrand|rename the project|organization rename|zcodium-data-root|独立版本体系|ZCode Open Audit/,
    ],
  ],
  ["格式化(oxfmt)", [/oxfmt/, /^fix\(fmt\)/, /^\s*chore\(fmt\)/]],
  [
    "发版/文档/台账杂务",
    [
      /^chore: bump/,
      /^docs\(/,
      /^chore\(release\)/,
      /^chore\(licenses\)/,
      /^chore\(changelog\)/,
      /^ci:/,
      /^ci\(/,
      /^design:/,
      /^chore: sync upstream/,
      /^chore: keep LICENSE/,
      /^chore: relicense/,
    ],
  ],
  ["OpenViking/记忆", [/OpenViking|openviking|memory\)|记忆/]],
  ["探针/重试预算", [/probe|探针|retry-budget|重试预算/]],
  ["多目录 additionalDirectories", [/additionalDirectories|多目录|projects\)/]],
  ["gen-ui", [/gen-ui|visualize|presentation surface/]],
  ["视觉桥接", [/视觉桥接/]],
  [
    "Provider/TLS/请求头",
    [
      /provider|TLS|自签证书|api\.headers|sessionId|insecure-tls|保护头|远端可用模型|套餐|拉平|adapters\): system/,
    ],
  ],
  ["用户脚本/浏览器", [/userscripts|browser\)|browser-use|cookies/]],
  ["CUA/Computer Use", [/cua\)|Computer Use|computer-use/]],
  ["办公插件/技能", [/office|办公|skills\)|plugins\)/]],
  ["SSH TOFU/remote", [/TOFU|remote\)|ssh/]],
  ["测试门禁/构建", [/gate\)|verify:pre-push|build\)|构建|typecheck|tsup|tsx/]],
];
function family(h, s) {
  if (/^872ad960|^77432b6d/.test(h)) return "BASE(上游开源基线)";
  if (XSHA && h.startsWith(XSHA)) return "UNDO撤销后的行(需人判)";
  if (/^docs:|^design:|^ci:|^chore: (keep|relicense|follow|drop|delete the legacy)/.test(s))
    return "发版/文档/台账杂务";
  for (const [name, res] of FAM) if (res.some((re) => re.test(h) || re.test(s))) return name;
  return (
    "特性:" +
    s
      .replace(/\s*\(#[0-9]+\)$/, "")
      .replace(/^(feat|fix|refactor|perf|test|chore)(\([^)]*\))?!?:\s*/, "")
      .slice(0, 46)
  );
}

const hunksAll = [];
let filesDone = 0;
for (const res of results) {
  if (res.conflicts <= 0) continue;
  const mergedPath = path.join(dir, res.p.replaceAll("/", "__"));
  const merged = fs.readFileSync(mergedPath, "utf8").split("\n");
  let blame;
  try {
    blame = execFileSync(
      "git",
      ["-C", repo, "blame", "-l", "--line-porcelain", "--contents", mergedPath, OURS, "--", res.p],
      { maxBuffer: 1 << 28 },
    ).toString();
  } catch (e) {
    hunksAll.push({
      p: res.p,
      note: "blame failed: " + String(e.message).slice(0, 120),
      kinds: [],
    });
    continue;
  }
  // blame 输出：每个内容行以 "<sha> <orig> <final> <num>" 开头，随后若干元数据行，最后 "\t<content>"
  const lineSha = [];
  let curSha = null;
  for (const line of blame.split("\n")) {
    if (line.startsWith("\t")) {
      lineSha.push(curSha);
      continue;
    }
    const m = /^([0-9a-f]{40}) \d+ \d+(?: \d+)?$/.exec(line);
    if (m) curSha = m[1];
  }
  // 解析合并结果的冲突块，记录本仓侧行在合并结果里的行号
  let state = null,
    cur = null;
  const shaCache = new Map();
  const famOf = (sha) => {
    if (sha === ZERO) return "（未提交/空白）";
    if (shaCache.has(sha)) return shaCache.get(sha);
    let f = "?";
    try {
      const s = execFileSync("git", ["-C", repo, "log", "-1", "--format=%H\t%s", sha], {
        encoding: "utf8",
      }).trim();
      const [, subj] = s.split("\t");
      f = family(sha, subj);
    } catch {
      f = "?";
    }
    shaCache.set(sha, f);
    return f;
  };
  for (let i = 0; i < merged.length; i++) {
    const line = merged[i];
    if (line.startsWith("<<<<<<< ")) {
      cur = { startOurs: i + 1, shas: new Set(), theirsLines: 0, baseLines: 0, oursLines: 0 };
      state = "ours";
      continue;
    }
    if (line.startsWith("||||||| ")) {
      state = "base";
      continue;
    }
    if (line === "=======" && cur) {
      state = "theirs";
      continue;
    }
    if (line.startsWith(">>>>>>> ") && cur) {
      const fams = [...cur.shas].map(famOf);
      hunksAll.push({
        p: res.p,
        fams: [...new Set(fams)],
        oursLines: cur.oursLines,
        theirsLines: cur.theirsLines,
        baseLines: cur.baseLines,
        shas: [...cur.shas],
      });
      cur = null;
      state = null;
      continue;
    }
    if (!cur || !state) continue;
    if (state === "ours") {
      cur.oursLines++;
      cur.shas.add(lineSha[i] ?? ZERO);
    } else if (state === "base") cur.baseLines++;
    else cur.theirsLines++;
  }
  filesDone++;
}
fs.writeFileSync(path.join(outdir, "blame-hunks.json"), JSON.stringify(hunksAll));

const count = (arr, f) => {
  const m = new Map();
  for (const x of arr) {
    const k = f(x);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const show = (t, e, n = 50) => {
  console.log(`\n== ${t}`);
  for (const [k, v] of e.slice(0, n)) console.log(String(v).padStart(6), k);
};
console.log(
  `conflict files processed ${filesDone}; hunks ${hunksAll.length}; blame failures ${hunksAll.filter((h) => h.note).length}`,
);
const MECH = new Set([
  "RTL-逻辑属性改名",
  "fa-IR 语言包",
  "格式化(oxfmt)",
  "发版/文档/台账杂务",
  "（未提交/空白）",
]);
const TELE = new Set(["遥测剥离", "去购买/分享/官方入口", "官方服务开关", "自动更新改源"]);
const BRAND = new Set(["换牌/改名/环境变量"]);
const cls = (h) => {
  if (h.note) return "blame失败";
  const f = h.fams.filter((x) => !x.startsWith("BASE("));
  const nonMech = f.filter((x) => !MECH.has(x));
  if (h.oursLines === 0) return "本仓整删";
  if (nonMech.length === 0)
    return f.length === 0 ? "本仓侧仅相邻/删除(取上游或保留删除)" : "仅机械族(RTL/格式/杂务)";
  if (nonMech.every((x) => TELE.has(x))) return "仅遥测/官方服务族";
  if (nonMech.every((x) => BRAND.has(x))) return "仅换牌族";
  if (nonMech.every((x) => TELE.has(x) || BRAND.has(x))) return "遥测+换牌族";
  return "含特性补丁";
};
show("冲突块按性质", count(hunksAll, cls));
const feat = hunksAll.filter((h) => cls(h) === "含特性补丁");
show(
  "「含特性补丁」块的本仓提交族（每块计入其全部非机械族，可重叠）",
  count(feat, (h) =>
    h.fams
      .filter((x) => !MECH.has(x) && !x.startsWith("BASE(") && !TELE.has(x) && !BRAND.has(x))
      .map((x) => "@" + x),
  ).slice(0, 40),
);
show(
  "「含特性补丁」块：非机械族组合",
  count(feat, (h) =>
    [...new Set(h.fams.filter((x) => !MECH.has(x) && !x.startsWith("BASE(")))].sort().join(" + "),
  ).slice(0, 40),
);
const featFiles = [...new Set(feat.map((h) => h.p))];
console.log(`\n含特性补丁的冲突文件数: ${featFiles.length}`);
show(
  "含特性补丁文件按目录",
  count(featFiles, (p) => rows.get(p).dir),
  30,
);
// 去掉 RTL 后还剩什么：若 DROP RTL，含 RTL 族的块由 codemod 规则处理
const rtlHunks = hunksAll.filter((h) => !h.note && h.fams.includes("RTL-逻辑属性改名"));
console.log(
  `\n涉及 RTL 族的冲突块: ${rtlHunks.length}（文件 ${new Set(rtlHunks.map((h) => h.p)).size}）`,
);
show(
  "纯 RTL 族(可直接套 codemod)文件的目录",
  count(
    hunksAll.filter(
      (h) =>
        !h.note &&
        h.fams.every(
          (x) => x === "RTL-逻辑属性改名" || x === "fa-IR 语言包" || x === "（未提交/空白）",
        ),
    ),
    (h) => rows.get(h.p).dir,
  ),
  20,
);
