import assert from "node:assert/strict";
import test from "node:test";
import { shouldEnableDefaultCuaProductHelper, shouldUseCuaPermissionService } from "../src/node.js";

test("Windows CUA uses trycua in-process runtime instead of the default product Helper", () => {
  assert.equal(shouldEnableDefaultCuaProductHelper({ platform: "darwin", env: {} }), true);
  assert.equal(shouldEnableDefaultCuaProductHelper({ platform: "win32", env: {} }), false);
  assert.equal(shouldEnableDefaultCuaProductHelper({ platform: "linux", env: {} }), false);
  assert.equal(
    shouldEnableDefaultCuaProductHelper({
      platform: "darwin",
      env: { ZCODE_CUA_PRODUCT_HELPER: "0" },
    }),
    false,
  );
});

test("CUA permission service is macOS TCC-only; Windows has no permission requirement", () => {
  assert.equal(shouldUseCuaPermissionService({ platform: "darwin", cuaEnabled: true }), true);
  assert.equal(shouldUseCuaPermissionService({ platform: "win32", cuaEnabled: true }), false);
  assert.equal(shouldUseCuaPermissionService({ platform: "darwin", cuaEnabled: false }), false);
});
