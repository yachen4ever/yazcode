// 撤销指定历史提交在本仓树上的效果，生成一个「main 减去退役提交」的合成提交 X（只在隔离仓里写对象）。
// 用法：node undo-commits.mjs <scratchRepo> <outdir> <sha1> [<sha2> ...]
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
const [scratch, outdir, ...D] = process.argv.slice(2);
const work = fs.mkdtempSync("/tmp/yaz-undo-");
const indexPath = path.join(work, "index");
const gitEnv = {
  ...process.env,
  GIT_INDEX_FILE: indexPath,
  GIT_AUTHOR_NAME: "rebaseline",
  GIT_AUTHOR_EMAIL: "rebaseline@local",
  GIT_COMMITTER_NAME: "rebaseline",
  GIT_COMMITTER_EMAIL: "rebaseline@local",
};
const git = (args, env = process.env, input) => {
  const r = spawnSync("git", ["-C", scratch, ...args], { env, input, maxBuffer: 1 << 30 });
  if (r.status !== 0)
    throw new Error(`git ${args.join(" ")} failed: ${r.stderr.toString().slice(0, 300)}`);
  return r.stdout;
};
const gitStr = (args, env = process.env) => git(args, env).toString("utf8");
const BASE = "13c7db62b";
const blobAt = (rev, p) => {
  try {
    return git(["cat-file", "blob", `${rev}:${p}`]);
  } catch {
    return null;
  }
};

// 1. D 的触达文件与时间顺序
const commits = D.map((sha) => ({
  sha: gitStr(["rev-parse", sha]).trim(),
  time: +gitStr(["log", "-1", "--format=%ct", sha]).trim(),
  subj: gitStr(["log", "-1", "--format=%s", sha]).trim(),
})).sort((a, b) => b.time - a.time); // 新→旧
const touched = new Map(); // path -> [commits (新→旧)]
for (const c of commits) {
  const files = gitStr(["show", "--name-only", "--format=", "--no-renames", c.sha])
    .split("\n")
    .filter(Boolean);
  for (const f of files) {
    if (!touched.has(f)) touched.set(f, []);
    touched.get(f).push(c);
  }
}
console.error(`D=${commits.length} commits, touched ${touched.size} files`);

// 2. 逐文件反向撤销（新→旧）
const run = (cmd, args) =>
  new Promise((resolve) => {
    const c2 = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "",
      err = "";
    c2.stdout.on("data", (d) => (out += d));
    c2.stderr.on("data", (d) => (err += d));
    c2.on("close", (code) => resolve({ code, out, err }));
  });
const results = new Map();
const jobs = [...touched.entries()];
let idx = 0;
async function worker() {
  for (;;) {
    const i = idx++;
    if (i >= jobs.length) return;
    const [p, cs] = jobs[i];
    let cur = blobAt(BASE, p);
    const notes = [];
    let status = "clean";
    if (!cur) {
      results.set(p, { status: "missing-in-base" });
      continue;
    }
    for (const c of cs) {
      const after = blobAt(c.sha, p);
      const before = blobAt(`${c.sha}^`, p);
      if (!after) {
        notes.push(`${c.sha.slice(0, 8)}:deleted`);
        status = "manual";
        continue;
      }
      if (!before) {
        // c 新增了该文件：撤销 = 删除；仅当其后没有再改过
        if (Buffer.compare(cur, after) === 0) {
          results.set(p, { status: "deleted", by: c.sha.slice(0, 8) });
          cur = null;
          break;
        }
        notes.push(`${c.sha.slice(0, 8)}:added-but-later-modified`);
        status = "manual";
        continue;
      }
      if (Buffer.compare(after, before) === 0) continue;
      // 撤销 c 对 p 的改动：base=after, ours=cur, theirs=before
      const f = (x) => path.join(work, `${i}.${x}`);
      const bins = [cur, after, before].some((b) => b.includes(0));
      if (bins) {
        if (Buffer.compare(cur, after) === 0) cur = before;
        else {
          notes.push(`${c.sha.slice(0, 8)}:binary-conflict`);
          status = "manual";
        }
        continue;
      }
      fs.writeFileSync(f("ours"), cur);
      fs.writeFileSync(f("base"), after);
      fs.writeFileSync(f("theirs"), before);
      const m = await run("git", [
        "merge-file",
        "-p",
        "-L",
        "current",
        "-L",
        "after",
        "-L",
        "before",
        f("ours"),
        f("base"),
        f("theirs"),
      ]);
      if (m.code !== 0) {
        notes.push(`${c.sha.slice(0, 8)}:undo-conflicts=${m.code > 128 ? "err" : m.code}`);
        status = "manual";
      }
      cur = Buffer.from(m.out, "utf8");
    }
    if (cur === null) continue;
    results.set(p, { status, notes, bytes: cur });
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

// 3. 入库并合成提交 X（父 = main）
git(["read-tree", BASE], gitEnv);
let n = 0;
const shaList = [];
const entries = [];
for (const [p, r] of results) {
  if (r.status === "deleted") {
    entries.push(`0 ${"0".repeat(40)}\t${p}\0`);
    continue;
  }
  if (r.status === "missing-in-base") continue;
  const f = path.join(work, `b${n++}`);
  fs.writeFileSync(f, r.bytes);
  shaList.push(f);
}
const shas = shaList.length
  ? git(["hash-object", "-w", "--stdin-paths"], gitEnv, shaList.join("\n") + "\n")
      .toString("utf8")
      .trim()
      .split("\n")
  : [];
const files = [...results.entries()].filter(
  ([, r]) => r.status !== "deleted" && r.status !== "missing-in-base",
);
console.error(
  `debug: results=${results.size} shaList=${shaList.length} shas=${shas.length} files=${files.length}`,
);
if (shas.length !== shaList.length) {
  // 对齐失败时逐个入库，定位坏文件
  throw new Error("hash-object count mismatch");
}
const mainTree = new Map();
for (const e of gitStr(["ls-tree", "-r", "-z", BASE]).split("\0")) {
  if (!e) continue;
  const t = e.indexOf("\t");
  mainTree.set(e.slice(t + 1), e.slice(0, t).split(" ")[0]);
}
files.forEach(([p], k) => entries.push(`${mainTree.get(p) ?? "100644"} ${shas[k]}\t${p}\0`));
if (entries.length) git(["update-index", "-z", "--index-info"], gitEnv, entries.join(""));
const tree = gitStr(["write-tree"], gitEnv).trim();
const X = gitStr(
  [
    "commit-tree",
    tree,
    "-p",
    BASE,
    "-m",
    `rebaseline-dryrun: undo retired inherited commits (${D.length})`,
  ],
  gitEnv,
).trim();
const out = {
  X,
  tree,
  commits: commits.map((c) => `${c.sha.slice(0, 8)} ${c.subj}`),
  files: Object.fromEntries(
    [...results.entries()].map(([p, r]) => [
      p,
      r.status === "deleted"
        ? { status: "deleted" }
        : { status: r.status, notes: r.notes, bytes: r.bytes?.length },
    ]),
  ),
};
fs.writeFileSync(path.join(outdir, "undo.json"), JSON.stringify(out));
fs.writeFileSync(path.join(outdir, "undo-commit.sha"), X + "\n");
const cnt = (f) => [...results.values()].filter(f).length;
console.log(
  JSON.stringify({
    X,
    total: results.size,
    deleted: cnt((r) => r.status === "deleted"),
    clean: cnt((r) => r.status === "clean"),
    manual: cnt((r) => r.status === "manual"),
  }),
);
for (const [p, r] of results)
  if (r.status === "manual") console.log("MANUAL", p, (r.notes ?? []).join(","));
fs.rmSync(work, { recursive: true, force: true });
