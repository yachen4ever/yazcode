import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collectMissingRelativeImports } from "../check-vendor-openviking.mjs";

// 部署入口闭包守卫：vendor 内容比对不校验 import 结构——运行时文件整批缺失/错位时，
// 漂移比对可能全绿而 hook.mjs 启动即 ERR_MODULE_NOT_FOUND（26.5.12 #49 实证）。
// 1.0.1 起 hosts/index.mjs 改为按 client id 动态 import（不再静态 import 各 host），
// 静态闭包不会有 hosts/zcode/host.mjs，因此它（连同 decode.mjs）必须作为显式入口；
// host.mjs 的 `../../lib/flow/*` 相对引用构成 zcode/lib 的主依赖链（issue #58）。
const VENDOR_ROOT = "vendor/openviking";
const ENTRY_FILES = [
  "zcode/scripts/hook.mjs",
  "zcode/scripts/uri-guard.mjs",
  "zcode/servers/mcp-proxy.mjs",
  "zcode/hosts/zcode/host.mjs",
];

/** 闭包锚：新架构的关键文件，缺一即入口不可用或 lib/flow 迁移不完整。 */
const REGRESSION_ANCHORS = [
  "zcode/hosts/index.mjs",
  "zcode/hosts/zcode/host.mjs",
  "zcode/hosts/zcode/decode.mjs",
  "zcode/lib/agent-hook-runtime.mjs",
  "zcode/lib/home.mjs",
  "zcode/lib/hook-io.mjs",
  "zcode/lib/flow/entry.mjs",
  "zcode/lib/capture-utils.mjs",
  "zcode/lib/uri-guard.mjs",
  "zcode/lib/flow/index.mjs",
  "zcode/lib/flow/capture.mjs",
  "zcode/lib/flow/prompt.mjs",
  "zcode/lib/flow/start.mjs",
  "zcode/lib/flow/pointer.mjs",
  "zcode/lib/flow/tool.mjs",
  "zcode/lib/flow/turns.mjs",
];

test("真实 vendor 树：部署入口的相对 import 闭包零断链", () => {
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

test("回归锚：zcode host/decode 与 lib/flow 全部在入口闭包内", () => {
  const { files } = collectMissingRelativeImports({
    rootDir: VENDOR_ROOT,
    entryFiles: ENTRY_FILES,
  });
  for (const anchor of REGRESSION_ANCHORS) {
    assert.ok(
      files.includes(anchor),
      `${anchor} 不在部署入口闭包内——1.0.1 的 hosts/zcode 与 lib/flow 迁移不完整`,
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

test("JSDoc 类型引用不算运行时断链（1.0.1 host.mjs/decode.mjs 的 host.d.mts）", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "ov-import-closure-"));
  try {
    writeFileSync(
      join(sandbox, "entry.mjs"),
      [
        '/** @param {import("./missing.d.mts").DecodeInput} input */',
        'import { ok } from "./ok.mjs";',
        "export const run = (input) => ok;",
        "",
      ].join("\n"),
    );
    writeFileSync(join(sandbox, "ok.mjs"), "export const ok = 1;\n");
    const result = collectMissingRelativeImports({
      rootDir: sandbox,
      entryFiles: ["entry.mjs"],
    });
    assert.deepEqual(result.missing, []);
    assert.deepEqual(result.files, ["entry.mjs", "ok.mjs"]);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});
