#!/usr/bin/env node
// 本地 node:test 套件入口（V4 重基线后 packages/*/test 混合了 node:test、vitest、
// WDIO e2e 与浏览器验收 fixture）。工程 vitest 由 scripts/engineering-test-files.json
// 的显式清单运行；这里只挑显式使用 node:test 的本地单测，并按包设置 tsconfig 以解析
// 包内路径别名（ui 的 `@/*`）。
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..");
const testRoots = [
  { root: "packages/shared/test" },
  { root: "packages/ui/test", tsconfig: "packages/ui/tsconfig.json" },
  { root: "packages/services/test" },
  { root: "packages/desktop/test" },
];
const TEST_FILE = /\.test\.(?:ts|mjs)$/u;
const NODE_TEST_IMPORT = /(?:from\s+|require\()["']node:test["']/u;

async function collect(directory) {
  let entries;
  try {
    entries = await readdir(join(repoRoot, directory), { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collect(path)));
    else if (entry.isFile() && TEST_FILE.test(entry.name)) files.push(path);
  }
  return files;
}

function runNodeTests(files, tsconfig) {
  return new Promise((resolveRun) => {
    const child = spawn(process.execPath, ["--import", "tsx", "--test", ...files], {
      cwd: repoRoot,
      env: tsconfig ? { ...process.env, TSX_TSCONFIG_PATH: tsconfig } : process.env,
      stdio: "inherit",
    });
    child.on("exit", (code, signal) => resolveRun(code ?? (signal ? 1 : 0)));
  });
}

let failed = false;
for (const { root, tsconfig } of testRoots) {
  const files = [];
  for (const file of await collect(root)) {
    // desktop/test/e2e 是 WDIO e2e spec；ui/test/browser 是浏览器验收 fixture（Vite +
    // 截图对比），都由各自 e2e/浏览器入口运行，不能当 node 单测执行。
    if (file.includes("/e2e/") || file.startsWith("packages/ui/test/browser/")) continue;
    if (!NODE_TEST_IMPORT.test(await readFile(join(repoRoot, file), "utf8"))) continue;
    files.push(file);
  }
  if (files.length === 0) continue;
  files.sort();
  const code = await runNodeTests(files, tsconfig);
  if (code !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
