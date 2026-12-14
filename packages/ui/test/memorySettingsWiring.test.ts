import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// #64/#70 回归守卫：辅助模块与 spec 在、但设置页组件接线丢失时，单测全绿而功能不在。
// 这里直接断言组件源码包含激活态与延迟落档两个接线点。
test("MemorySettingsSection keeps OpenViking activation and deferred provider wiring", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../src/settings/MemorySettingsSection.tsx", import.meta.url)),
    "utf8",
  );
  for (const marker of [
    "ovActivated",
    "pendingProvider",
    "resolveDisplayedMemoryProvider",
    "shouldDeferMemoryProviderPersistence",
    "resolveOpenVikingFeedbackKind",
  ]) {
    assert.ok(source.includes(marker), `missing wiring marker: ${marker}`);
  }
});
