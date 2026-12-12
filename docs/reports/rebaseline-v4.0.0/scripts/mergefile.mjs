// 反向分析第二步：以「真实基线」（本仓文件所源自的上游版本）做逐文件三方合并模拟。
// 用法：node mergefile.mjs <repo> <outdir> [mode]   mode = provenance | mergebase
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);
const [repo, outdir, mode = "provenance"] = process.argv.slice(2);
const rows = JSON.parse(fs.readFileSync(path.join(outdir, "ours.json"), "utf8"));
fs.rmSync(path.join(outdir, `merge-${mode}`), { recursive: true, force: true });
const resDir = path.join(outdir, `merge-${mode}`);
fs.mkdirSync(resDir, { recursive: true });
const tmp = path.join(resDir, "tmp");
fs.mkdirSync(tmp, { recursive: true });

const git = async (args) =>
  (await execFileP("git", ["-C", repo, ...args], { maxBuffer: 1 << 30 })).stdout;

// merge-base 模式：基线统一取 872ad960（U0），模拟正向 merge 的三方基
let baseTree = null;
if (mode === "mergebase") {
  const out = await git(["ls-tree", "-r", "-z", "872ad960de7ec172591f7e1952f7849229f94521"]);
  baseTree = new Map();
  for (const e of out.split("\0")) {
    if (!e) continue;
    const tab = e.indexOf("\t");
    baseTree.set(e.slice(tab + 1), e.slice(0, tab).split(" ")[2]);
  }
}

const targets = rows.filter((r) => r.cls === "LOCAL_DELTA" && r.inU10 && r.upChanged);
console.error(`targets ${targets.length}`);

function run(cmd, args, input) {
  return new Promise((resolve) => {
    const c = spawn(cmd, args, { stdio: [input ? "pipe" : "ignore", "pipe", "pipe"] });
    let out = "",
      err = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (err += d));
    c.on("close", (code) => resolve({ code, out, err }));
    if (input) c.stdin.end(input);
  });
}

let seq = 0;
const results = [];
const CONC = 10;
let idx = 0;
async function worker() {
  for (;;) {
    const i = idx++;
    if (i >= targets.length) return;
    const r = targets[i];
    const base =
      mode === "mergebase"
        ? baseTree.get(r.p)
        : (await git(["ls-tree", "872ad960de7ec172591f7e1952f7849229f94521", r.p])) && null;
    let baseSha;
    if (mode === "mergebase") baseSha = baseTree.get(r.p);
    else {
      // 从 ours.json 没存 base sha，重新解析：取 knearest 版本的 blob
      const revs = [
        "872ad960de7ec172591f7e1952f7849229f94521",
        "29628c9acdb81b703bbd4080c207a0e7ce5e276e",
        "aac4755666d09fdcd70272fcf063c077a639015f",
        "0a1fc56d279fd1001f78387bd81aec1c26767411",
        "3c5b227649371507ddc4eb46ac5133afe6db1cab",
        "a60ba6a7e5a06742270ca605f5d2cc2766afa7e1",
        "a9fe401eede6e6e5e01be9048679c206fe6f02d9",
        "b95ebaffeab641907b38652f45c1502bd762972d",
        "c5904686ea8341826b3affe5d993d06a134fa779",
        "fec975905a2abd4c07e35c40d51fa097a2258ec9",
        "a4b4445141eb7d3b3e99eada9292775383bfc44e",
      ];
      const line = await git(["ls-tree", revs[r.knear], "--", r.p]);
      baseSha = line.split(/\s+/)[2];
    }
    if (!baseSha) {
      results.push({ p: r.p, conflicts: -1, note: "no base" });
      continue;
    }
    const n = seq++;
    const f = (ext) => path.join(tmp, `${n}.${ext}`);
    const blob = async (sha, ext) => {
      const { stdout } = await execFileP("git", ["-C", repo, "cat-file", "blob", sha], {
        encoding: "buffer",
        maxBuffer: 1 << 28,
      });
      fs.writeFileSync(f(ext), stdout);
    };
    try {
      await blob(baseSha, "base");
      await blob(r.ours, "ours");
      await blob(r.u10, "theirs");
      const m = await run("git", [
        "merge-file",
        "-p",
        "--diff3",
        "-L",
        "ours",
        "-L",
        "base",
        "-L",
        "upstream",
        f("ours"),
        f("base"),
        f("theirs"),
      ]);
      const conflicts = m.code > 128 ? -2 : m.code;
      const safe = r.p.replaceAll("/", "__");
      if (conflicts !== 0) {
        const d = path.join(resDir, "conflict");
        fs.mkdirSync(d, { recursive: true });
        fs.writeFileSync(path.join(d, safe), m.out);
      } else {
        const d = path.join(resDir, "clean");
        fs.mkdirSync(d, { recursive: true });
        fs.writeFileSync(path.join(d, safe), m.out);
      }
      results.push({
        p: r.p,
        conflicts,
        baseSha,
        dir: r.dir,
        dist: r.dist,
        up: r.upAdd + r.upDel,
        boundarySame: r.boundarySame,
        knear: r.knear,
      });
    } catch (e) {
      results.push({ p: r.p, conflicts: -3, note: String(e).slice(0, 200) });
    }
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(path.join(outdir, `merge-${mode}.json`), JSON.stringify(results));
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
  "status",
  count(results, (r) =>
    r.conflicts === 0
      ? "CLEAN"
      : r.conflicts > 0
        ? "CONFLICT"
        : `ERR ${r.conflicts} ${r.note ?? ""}`,
  ),
);
const cf = results.filter((r) => r.conflicts > 0);
show(
  "conflict hunks histogram",
  count(cf, (r) =>
    r.conflicts === 1
      ? "1"
      : r.conflicts === 2
        ? "2"
        : r.conflicts <= 5
          ? "3-5"
          : r.conflicts <= 15
            ? "6-15"
            : ">15",
  ),
);
show(
  "CONFLICT by dir",
  count(cf, (r) => r.dir),
  40,
);
show(
  "CONFLICT by boundarySame",
  count(cf, (r) => String(r.boundarySame)),
);
show(
  "CLEAN by dir",
  count(
    results.filter((r) => r.conflicts === 0),
    (r) => r.dir,
  ),
  40,
);
console.log(`total conflict hunks: ${cf.reduce((s, r) => s + r.conflicts, 0)}`);
