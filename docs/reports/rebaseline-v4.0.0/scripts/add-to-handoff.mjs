// 在 handoff 分支顶端追加一个提交，放入脚本与分析报告（只在隔离仓操作）。
// 用法：node add-to-handoff.mjs <scratchRepo> <branch> <message>   （stdin 每行：src<TAB>dst）
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const [scratch, branch, message] = process.argv.slice(2);
const work = fs.mkdtempSync("/tmp/yaz-add-");
const gitEnv = { ...process.env, GIT_INDEX_FILE: path.join(work, "index") };
const git = (args, env = process.env, input) => {
  const r = spawnSync("git", ["-C", scratch, ...args], { env, input, maxBuffer: 1 << 30 });
  if (r.status !== 0)
    throw new Error(`git ${args.join(" ")} failed: ${r.stderr.toString().slice(0, 300)}`);
  return r.stdout.toString("utf8");
};
const list = fs
  .readFileSync(0, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => {
    const t = l.indexOf("\t");
    return { src: l.slice(0, t), dst: l.slice(t + 1) };
  });
const head = git(["rev-parse", `refs/heads/${branch}`]).trim();
git(["read-tree", head], gitEnv);
const shas = git(
  ["hash-object", "-w", "--stdin-paths"],
  process.env,
  list.map((x) => x.src).join("\n") + "\n",
)
  .trim()
  .split("\n");
git(
  ["update-index", "-z", "--index-info"],
  gitEnv,
  list.map((x, i) => `100644 ${shas[i]}\t${x.dst}\0`).join(""),
);
const tree = git(["write-tree"], gitEnv).trim();
const commit = git(["commit-tree", tree, "-p", head, "-m", message]).trim();
git(["update-ref", `refs/heads/${branch}`, commit]);
console.log(JSON.stringify({ branch, commit, files: list.length }));
fs.rmSync(work, { recursive: true, force: true });
