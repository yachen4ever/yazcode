// 反向分析第一步：逐路径 provenance 分类（只读，不写仓库）。
// 用法：node classify.mjs <repo> <outdir>
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);
const [repo, outdir] = process.argv.slice(2);
fs.mkdirSync(outdir, { recursive: true });

export const UP = [
  ["U0", "872ad960de7ec172591f7e1952f7849229f94521", "3.14.0"],
  ["U1", "29628c9acdb81b703bbd4080c207a0e7ce5e276e", "3.14.3"],
  ["U2", "aac4755666d09fdcd70272fcf063c077a639015f", "3.15.1"],
  ["U3", "0a1fc56d279fd1001f78387bd81aec1c26767411", "3.16.1"],
  ["U4", "3c5b227649371507ddc4eb46ac5133afe6db1cab", "3.16.2"],
  ["U5", "a60ba6a7e5a06742270ca605f5d2cc2766afa7e1", "3.17.1"],
  ["U6", "a9fe401eede6e6e5e01be9048679c206fe6f02d9", "3.17.2"],
  ["U7", "b95ebaffeab641907b38652f45c1502bd762972d", "3.18.0"],
  ["U8", "c5904686ea8341826b3affe5d993d06a134fa779", "3.18.1"],
  ["U9", "fec975905a2abd4c07e35c40d51fa097a2258ec9", "3.18.2"],
  ["U10", "a4b4445141eb7d3b3e99eada9292775383bfc44e", "4.0.0"],
];
const OURS = process.env.OURS ?? "main";
// yazcode 分叉点：首个 yachen 提交 9df4b9c13 的父提交（ZCodium 时代末态）
const BOUNDARY = "1f5a69e3d";

const git = async (args) =>
  (await execFileP("git", ["-C", repo, ...args], { maxBuffer: 1 << 30 })).stdout;

function lsTreeParse(out) {
  const m = new Map();
  for (const e of out.split("\0")) {
    if (!e) continue;
    const tab = e.indexOf("\t");
    const [mode, type, sha] = e.slice(0, tab).split(" ");
    m.set(e.slice(tab + 1), { mode, type, sha });
  }
  return m;
}

const trees = {};
for (const [id, rev] of UP) trees[id] = lsTreeParse(await git(["ls-tree", "-r", "-z", rev]));
trees.ours = lsTreeParse(await git(["ls-tree", "-r", "-z", OURS]));
trees.boundary = lsTreeParse(await git(["ls-tree", "-r", "-z", BOUNDARY]));

// 本仓历史：path -> 触达提交（新→旧）
const hist = new Map();
{
  const out = await git([
    "log",
    "--format=C\t%H\t%ad\t%an\t%s",
    "--date=short",
    "--name-only",
    "--no-renames",
    "--no-merges",
    "872ad960.." + OURS,
  ]);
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
// 本仓删除记录：path -> 最近一次删除它的提交
const deletedBy = new Map();
{
  const out = await git([
    "log",
    "--diff-filter=D",
    "--format=C\t%H\t%ad\t%an\t%s",
    "--date=short",
    "--name-only",
    "--no-renames",
    "--no-merges",
    "872ad960.." + OURS,
  ]);
  let cur = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("C\t")) {
      const [, h, d, a, s] = line.split("\t");
      cur = { h, d, a, s };
      continue;
    }
    if (!line || !cur) continue;
    if (!deletedBy.has(line)) deletedBy.set(line, cur);
  }
}

// 并发 diff 池
const numstatCache = new Map();
let inflight = 0;
const waiting = [];
function numstat(a, b) {
  const key = a + b;
  if (numstatCache.has(key)) return Promise.resolve(numstatCache.get(key));
  const p = new Promise((resolve, reject) => {
    const run = async () => {
      try {
        const out = await git(["diff", "--numstat", a, b]);
        const [add, del] = out.split("\t");
        const res =
          add === "-"
            ? { add: -1, del: -1, binary: true }
            : { add: +add, del: +del, binary: false };
        numstatCache.set(key, res);
        resolve(res);
      } catch (e) {
        reject(e);
      } finally {
        inflight--;
        const next = waiting.shift();
        if (next) next();
      }
    };
    if (inflight < 12) {
      inflight++;
      run();
    } else
      waiting.push(() => {
        inflight++;
        run();
      });
  });
  return p;
}

const dir2 = (p) => p.split("/").slice(0, 2).join("/");
const rows = [];
for (const [p, o] of trees.ours) {
  const up = UP.map(([id]) => (trees[id].has(p) ? trees[id].get(p) : null));
  const eq = [];
  up.forEach((e, k) => {
    if (e && e.sha === o.sha) eq.push(k);
  });
  const inU10 = up[10] !== null;
  const row = {
    p,
    ours: o.sha,
    inU10,
    u10: up[10]?.sha ?? null,
    mode: o.mode,
    dir: dir2(p),
    boundarySame: trees.boundary.get(p)?.sha === o.sha,
    histLen: hist.get(p)?.length ?? 0,
    last: hist.get(p)?.[0] ?? null,
  };
  if (inU10 && up[10].sha === o.sha) row.cls = "SAME_V4";
  else if (eq.length) {
    row.cls = inU10 ? "UPSTREAM_BLOB" : "UPSTREAM_BLOB_REMOVED_UPSTREAM";
    row.kmin = eq[0];
    row.kmax = eq[eq.length - 1];
  } else if (up.some((e) => e)) {
    row.cls = "LOCAL_DELTA";
  } else {
    row.cls = "OURS_ONLY_NEVER_UPSTREAM";
  }
  rows.push(row);
}

// LOCAL_DELTA：找最近上游版本
const local = rows.filter((r) => r.cls === "LOCAL_DELTA");
console.error(`LOCAL_DELTA ${local.length}`);
await Promise.all(
  local.map(async (row) => {
    const p = row.p;
    const cands = [];
    for (let k = 0; k < UP.length; k++) {
      const e = trees[UP[k][0]].get(p);
      if (e && !cands.some((c) => c.sha === e.sha)) cands.push({ k, sha: e.sha });
    }
    const scored = await Promise.all(
      cands.map(async (c) => ({ ...c, ...(await numstat(row.ours, c.sha)) })),
    );
    scored.sort((x, y) => {
      const dx = (x.binary ? 1e9 : x.add + x.del) - (y.binary ? 1e9 : y.add + y.del);
      return dx !== 0 ? dx : y.k - x.k;
    });
    const best = scored[0];
    row.knear = best.k;
    row.deltaAdd = best.add;
    row.deltaDel = best.del;
    row.deltaBinary = best.binary;
    row.runnerK = scored[1]?.k ?? null;
    row.runnerDist = scored[1] ? (scored[1].binary ? -1 : scored[1].add + scored[1].del) : null;
    row.dist = best.binary ? -1 : best.add + best.del;
    if (row.inU10 && row.u10 !== best.sha) {
      const upDelta = await numstat(best.sha, row.u10);
      row.upAdd = upDelta.add;
      row.upDel = upDelta.del;
      row.upChanged = true;
    } else {
      row.upChanged = false;
    }
  }),
);

// 上游独有路径（U10 有、本仓无）
const upOnly = [];
for (const [p, e] of trees[UP[10][0]]) {
  if (trees.ours.has(p)) continue;
  const first = UP.findIndex(([id]) => trees[id].has(p));
  const seg = p.split("/");
  const top1 = seg[0];
  const top2 = seg.slice(0, 2).join("/");
  const top3 = seg.slice(0, 3).join("/");
  const upOnlyRow = {
    p,
    sha: e.sha,
    firstSeen: first,
    dir: top2,
    top1inOurs: [...trees.ours.keys()].some((q) => q === top1 || q.startsWith(top1 + "/")),
  };
  upOnly.push(upOnlyRow);
}
// 目录存在性（避免 O(n²)）
const dirsOurs = new Set();
for (const q of trees.ours.keys()) {
  const seg = q.split("/");
  for (let i = 1; i <= 3 && i < seg.length; i++) dirsOurs.add(seg.slice(0, i).join("/"));
}
for (const r of upOnly) {
  const seg = r.p.split("/");
  r.top1inOurs = dirsOurs.has(seg[0]);
  r.top2inOurs = dirsOurs.has(seg.slice(0, 2).join("/"));
  r.top3inOurs = dirsOurs.has(seg.slice(0, 3).join("/"));
  r.deletedBy = deletedBy.get(r.p) ?? null;
  r.cls = r.deletedBy ? "DELETED_BY_US" : "UPSTREAM_NEW";
}

fs.writeFileSync(path.join(outdir, "ours.json"), JSON.stringify(rows));
fs.writeFileSync(path.join(outdir, "uponly.json"), JSON.stringify(upOnly));

// ---- 汇总 ----
const count = (arr, f) => {
  const m = new Map();
  for (const x of arr) {
    const k = f(x);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const show = (title, entries, n = 40) => {
  console.log(`\n== ${title}`);
  for (const [k, v] of entries.slice(0, n)) console.log(`${String(v).padStart(7)}  ${k}`);
};
show(
  "ours paths by class",
  count(rows, (r) => r.cls),
);
show(
  "UPSTREAM_BLOB: kmax (最新匹配版本)",
  count(
    rows.filter((r) => r.cls === "UPSTREAM_BLOB"),
    (r) => `${UP[r.kmax][0]} v${UP[r.kmax][2]}`,
  ),
);
show(
  "UPSTREAM_BLOB_REMOVED_UPSTREAM: kmax",
  count(
    rows.filter((r) => r.cls === "UPSTREAM_BLOB_REMOVED_UPSTREAM"),
    (r) => `${UP[r.kmax][0]} v${UP[r.kmax][2]}`,
  ),
);
show(
  "UPSTREAM_BLOB by dir",
  count(
    rows.filter((r) => r.cls === "UPSTREAM_BLOB"),
    (r) => r.dir,
  ),
  30,
);
const ld = rows.filter((r) => r.cls === "LOCAL_DELTA");
show(
  "LOCAL_DELTA: knearest",
  count(ld, (r) => `${UP[r.knear][0]} v${UP[r.knear][2]}`),
);
show(
  "LOCAL_DELTA: upChanged(基→v4 上游也改)",
  count(ld, (r) => String(r.upChanged)),
);
show(
  "LOCAL_DELTA: boundarySame(ZCodium 时代后未动)",
  count(ld, (r) => String(r.boundarySame)),
);
show(
  "LOCAL_DELTA: boundarySame × upChanged",
  count(ld, (r) => `boundarySame=${r.boundarySame} upChanged=${r.upChanged} inU10=${r.inU10}`),
);
show(
  "LOCAL_DELTA by dir",
  count(ld, (r) => r.dir),
  40,
);
show(
  "LOCAL_DELTA upChanged by dir",
  count(
    ld.filter((r) => r.upChanged),
    (r) => r.dir,
  ),
  40,
);
show(
  "LOCAL_DELTA upChanged: dist bucket (本仓改动行数)",
  count(
    ld.filter((r) => r.upChanged),
    (r) =>
      r.dist < 0
        ? "binary"
        : r.dist <= 10
          ? "<=10"
          : r.dist <= 50
            ? "11-50"
            : r.dist <= 200
              ? "51-200"
              : r.dist <= 1000
                ? "201-1000"
                : ">1000",
  ),
);
show(
  "LOCAL_DELTA upChanged: up delta bucket (上游改动行数)",
  count(
    ld.filter((r) => r.upChanged),
    (r) =>
      r.upAdd + r.upDel <= 50
        ? "<=50"
        : r.upAdd + r.upDel <= 200
          ? "51-200"
          : r.upAdd + r.upDel <= 1000
            ? "201-1000"
            : ">1000",
  ),
);
show(
  "OURS_ONLY_NEVER_UPSTREAM by dir",
  count(
    rows.filter((r) => r.cls === "OURS_ONLY_NEVER_UPSTREAM"),
    (r) => r.dir,
  ),
  40,
);
show(
  "UPSTREAM_NEW / DELETED_BY_US",
  count(upOnly, (r) => r.cls),
);
show(
  "DELETED_BY_US by commit",
  count(
    upOnly.filter((r) => r.cls === "DELETED_BY_US"),
    (r) => `${r.deletedBy.h} ${r.deletedBy.d} ${r.deletedBy.s.slice(0, 70)}`,
  ),
  40,
);
show(
  "DELETED_BY_US by dir",
  count(
    upOnly.filter((r) => r.cls === "DELETED_BY_US"),
    (r) => r.dir,
  ),
  40,
);
show(
  "UPSTREAM_NEW by dir (top1inOurs)",
  count(
    upOnly.filter((r) => r.cls === "UPSTREAM_NEW"),
    (r) => `${r.top1inOurs ? "LIVE " : "CUT  "} ${r.dir}`,
  ),
  80,
);
show(
  "UPSTREAM_NEW firstSeen",
  count(
    upOnly.filter((r) => r.cls === "UPSTREAM_NEW"),
    (r) => `${UP[r.firstSeen][0]} v${UP[r.firstSeen][2]}`,
  ),
);
console.log("\ndone");
