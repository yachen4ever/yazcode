import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collectMissingRelativeImports } from "../check-vendor-openviking.mjs";

// issue #49 结构守卫：vendor 内容比对不校验 import 结构——hosts/index.mjs 静态
// import 的 host dispatch .mjs 被 26.5.12 白名单重建误裁后，漂移比对全绿但
// hook.mjs 启动即 ERR_MODULE_NOT_FOUND。本测试钉死「部署入口闭包零断链」。

const VENDOR_ROOT = "vendor/openviking";
const ENTRY_FILES = ["zcode/scripts/hook.mjs", "zcode/servers/mcp-proxy.mjs"];

/** #49 误裁清单（上游 e13f0441 重拷）：必须留在入口闭包内，防再次「清理」掉。 */
const REGRESSION_ANCHORS = [
  "zcode/hosts/index.mjs",
  "zcode/hosts/antigravity.mjs",
  "zcode/hosts/cursor.mjs",
  "zcode/hosts/cursor-transcript.mjs",
  "zcode/hosts/kimicode.mjs",
  "zcode/hosts/kimicode-turns.mjs",
  "zcode/hosts/qoder.mjs",
  "zcode/hosts/qoder-turns.mjs",
  "zcode/hosts/trae.mjs",
  "zcode/hosts/trae-turns.mjs",
];

test("真实 vendor 树：两个部署入口的相对 import 闭包零断链", () => {
  const { reachable, missing } = collectMissingRelativeImports({
    rootDir: VENDOR_ROOT,
    entryFiles: ENTRY_FILES,
  });
  assert.ok(reachable > 0, "vendor/openviking 为空，守卫失去意义");
  assert.deepEqual(
    missing,
    [],
    `部署入口存在断链 import，hook.mjs 启动将报 ERR_MODULE_NOT_FOUND:\n${missing
      .map((entry) => `  ${entry.from} -> ${entry.specifier}`)
      .join("\n")}`,
  );
});

test("回归锚：#49 误裁的 9 个 host .mjs 全部在入口闭包内", () => {
  const { files } = collectMissingRelativeImports({
    rootDir: VENDOR_ROOT,
    entryFiles: ENTRY_FILES,
  });
  for (const anchor of REGRESSION_ANCHORS) {
    assert.ok(
      files.includes(anchor),
      `${anchor} 不在部署入口闭包内——若已被「清理」，index.mjs 的 import 断链会复现`,
    );
  }
});

test("负例 fixture：缺失目标与非文件目标都会被报告", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "ov-import-closure-"));
  try {
    writeFileSync(
      join(sandbox, "entry.mjs"),
      ['import { ok } from "./ok.mjs";', 'import { gone } from "./missing.mjs";', ""].join("\n"),
    );
    writeFileSync(join(sandbox, "ok.mjs"), "export const ok = 1;\n");
    mkdirSync(join(sandbox, "adir"));
    writeFileSync(
      join(sandbox, "dir-import.mjs"),
      ['import { gone } from "./adir";', ""].join("\n"),
    );

    const entryOnly = collectMissingRelativeImports({
      rootDir: sandbox,
      entryFiles: ["entry.mjs"],
    });
    assert.equal(entryOnly.missing.length, 1);
    assert.equal(entryOnly.missing[0].specifier, "./missing.mjs");
    assert.deepEqual(entryOnly.files, ["entry.mjs", "ok.mjs"]);

    const dirImport = collectMissingRelativeImports({
      rootDir: sandbox,
      entryFiles: ["dir-import.mjs"],
    });
    assert.equal(dirImport.missing.length, 1, "import 指向目录（非文件）必须按断链报告");
    assert.equal(dirImport.missing[0].specifier, "./adir");
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test("负例 fixture：入口文件自身缺失也按断链报告", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "ov-import-closure-"));
  try {
    const result = collectMissingRelativeImports({
      rootDir: sandbox,
      entryFiles: ["nope.mjs"],
    });
    assert.equal(result.missing.length, 1);
    assert.equal(result.files.length, 1);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});
