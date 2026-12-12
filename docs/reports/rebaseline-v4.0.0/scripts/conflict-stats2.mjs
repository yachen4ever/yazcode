// 冲突块定性 v2：更多机械规则 + 按本仓历史提交做特性归因。
// 用法：node conflict-stats2.mjs <repo> <outdir>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [repo, outdir] = process.argv.slice(2);
const dir = path.join(outdir, "merge-provenance", "conflict");
const results = JSON.parse(fs.readFileSync(path.join(outdir, "merge-provenance.json"), "utf8"));
const rows = new Map(
  JSON.parse(fs.readFileSync(path.join(outdir, "ours.json"), "utf8")).map((r) => [r.p, r]),
);

const TELE_STRONG =
  /armsRum|ArmsRum|ARMS|@arms\/rum|arms_env|armsEnv|[Tt]elemetry|otlp|Otlp|OTLP|\bTtft\b|\bTTFT\b|userActionTrace|UserActionTrace|rendererActionTrace|RendererActionTrace|ResourceTelemetry|crashCapture|CrashCapture|remoteUsageTelemetry|CodingPlanFunnel|armsCustomEvent|ArmsCustomEvent|telemetryCore/;

const unbrand = (s) =>
  s
    .replace(/\.yazcode/g, ".zcode")
    .replace(/yazcode/g, "zcode")
    .replace(/YAZCODE/g, "ZCODE")
    .replace(/yazCode/g, "zcode")
    .replace(/YazCode/g, "ZCode")
    .replace(/yazl/g, "zl");
const nows = (s) =>
  s
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").replace(/[,;]$/, "").trim())
    .filter(Boolean)
    .join("\n");

// 本仓历史：path -> 提交列表（新→旧，仅非 merge）
const hist = new Map();
{
  const out = execFileSync(
    "git",
    [
      "-C",
      repo,
      "log",
      "--format=C\t%H\t%ad\t%an\t%s",
      "--date=short",
      "--name-only",
      "--no-renames",
      "--no-merges",
      "872ad960..main",
    ],
    { maxBuffer: 1 << 30 },
  ).toString();
  let cur = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("C\t")) {
      const [, h, d, a, s] = line.split("\t");
      cur = { h, d, a, s };
      continue;
    }
    if (!line || !cur) continue;
    if (!hist.has(line)) hist.set(line, []);
    const arr = hist.get(line);
    if (arr[arr.length - 1]?.h !== cur.h) arr.push(cur);
  }
}

const stats = {};
const bump = (k) => (stats[k] = (stats[k] ?? 0) + 1);
const perFile = [];
const real = [];
for (const res of results) {
  if (res.conflicts <= 0) continue;
  const text = fs.readFileSync(path.join(dir, res.p.replaceAll("/", "__")), "utf8");
  const hunks = [];
  let cur = null,
    state = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("<<<<<<< ")) {
      cur = { ours: [], base: [], theirs: [] };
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
      hunks.push(cur);
      cur = null;
      state = null;
      continue;
    }
    if (cur && state) cur[state].push(line);
  }
  const fk = { p: res.p, kinds: [], realHunks: 0 };
  for (const h of hunks) {
    const o = h.ours.join("\n"),
      b = h.base.join("\n"),
      t = h.theirs.join("\n");
    let kind;
    if (o === b) kind = "R1 ours≡base";
    else if (t === b) kind = "R2 theirs≡base";
    else if (h.ours.length === 0)
      kind = TELE_STRONG.test(t) ? "R3 本仓整删·上游改的是遥测" : "R3 本仓整删·上游改";
    else if (h.theirs.length === 0) kind = "R4 上游整删·本仓改";
    else if (unbrand(o) === b) kind = "R5 纯换牌";
    else if (unbrand(o) === unbrand(b)) kind = "R5 纯换牌(松)";
    else if (nows(unbrand(o)) === nows(b)) kind = "R6 换牌+空白格式差异";
    else if (TELE_STRONG.test(b) && h.ours.length < h.base.length && !TELE_STRONG.test(o))
      kind = "R7 本仓剥离遥测·上游也改了该段";
    else if (
      TELE_STRONG.test(t) &&
      !TELE_STRONG.test(o) &&
      h.ours.every((l) => l.trim() === "" || o.length < b.length)
    )
      kind = "R7b 上游新增遥测·本仓无";
    else kind = "REAL";
    bump(kind);
    fk.kinds.push(kind);
    if (kind === "REAL") {
      fk.realHunks++;
      const commits = (hist.get(res.p) ?? []).filter(
        (c) =>
          !/^chore: bump|^docs\(|^chore\(release\)|^chore\(licenses\)|^test\(|^chore\(changelog\)|^docs\b/.test(
            c.s,
          ),
      );
      real.push({
        p: res.p,
        o,
        b,
        t,
        commits: commits.map((c) => `${c.d} ${c.s.slice(0, 80)}`),
        boundarySame: rows.get(res.p).boundarySame,
      });
    }
  }
  perFile.push(fk);
}
console.log("== hunk kinds");
for (const [k, v] of Object.entries(stats).sort((a, b) => b[1] - a[1]))
  console.log(String(v).padStart(6), k);
const withReal = perFile.filter((f) => f.realHunks > 0);
console.log(
  `\nfiles with conflicts ${perFile.length}; files with REAL ${withReal.length}; REAL hunks ${real.length}`,
);
const count = (arr, f) => {
  const m = new Map();
  for (const x of arr) {
    const k = f(x);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
console.log("\n== REAL files by era");
for (const [k, v] of count(withReal, (f) =>
  rows.get(f.p).boundarySame ? "ZCodium 时代后未动" : "yazcode 时代改过",
))
  console.log(String(v).padStart(6), k);
// 特性归因：按「触及该文件的本仓提交」统计（一个文件可归多个特性）
console.log("\n== REAL 文件的历史提交归因（文件数，top 45）");
for (const [k, v] of count(withReal, (f) =>
  [
    ...new Set((hist.get(f.p) ?? []).map((c) => c.s.replace(/\s*\(#[0-9]+\)$/, "").slice(0, 84))),
  ].map((s) => `@${s}`),
).slice(0, 45))
  console.log(String(v).padStart(6), k);
console.log("\n== REAL 文件：本仓历史提交条数");
for (const [k, v] of count(withReal, (f) => {
  const n = (hist.get(f.p) ?? []).length;
  return n === 0 ? "0" : n === 1 ? "1" : n <= 3 ? "2-3" : n <= 8 ? "4-8" : ">8";
}))
  console.log(String(v).padStart(6), k);
fs.writeFileSync(path.join(outdir, "real-v2.json"), JSON.stringify(real));
fs.writeFileSync(
  path.join(outdir, "conflict-files-v2.json"),
  JSON.stringify(
    perFile.map((f) => ({
      ...f,
      boundarySame: rows.get(f.p).boundarySame,
      dist: rows.get(f.p).dist,
      dir: rows.get(f.p).dir,
    })),
  ),
);
