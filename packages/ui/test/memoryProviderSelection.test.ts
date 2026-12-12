import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MemoryProvider } from "@zcode/shared";
import {
  resolveDisplayedMemoryProvider,
  shouldDeferMemoryProviderPersistence,
} from "../src/settings/memoryProviderSelection.js";

/** issue #70：首次启用先显示表单、档位不落盘；只有保存并启用成功后才落 openviking。 */

describe("OpenViking first-enable display state", () => {
  it("defers persistence only when selecting openviking from another provider", () => {
    assert.equal(shouldDeferMemoryProviderPersistence("disable", "openviking"), true);
    assert.equal(shouldDeferMemoryProviderPersistence("local", "openviking"), true);
    assert.equal(shouldDeferMemoryProviderPersistence("openviking", "openviking"), false);
    assert.equal(shouldDeferMemoryProviderPersistence("disable", "local"), false);
    assert.equal(shouldDeferMemoryProviderPersistence("local", "disable"), false);
  });

  it("shows the pending provider while the persisted provider stays unchanged", () => {
    assert.equal(resolveDisplayedMemoryProvider("disable", "openviking"), "openviking");
    assert.equal(resolveDisplayedMemoryProvider("local", null), "local");
    assert.equal(resolveDisplayedMemoryProvider("openviking", null), "openviking");
  });

  it("keeps the persisted provider until activation, then follows it", () => {
    let persisted: MemoryProvider = "disable";
    let pending: MemoryProvider | null = null;

    // 下拉选 OpenViking：只进入展示态。
    assert.equal(shouldDeferMemoryProviderPersistence(persisted, "openviking"), true);
    pending = "openviking";
    assert.equal(resolveDisplayedMemoryProvider(persisted, pending), "openviking");
    assert.equal(persisted, "disable");

    // 展示态下切回 local：即时落盘，展示态清空。
    assert.equal(shouldDeferMemoryProviderPersistence(persisted, "local"), false);
    pending = null;
    persisted = "local";
    assert.equal(resolveDisplayedMemoryProvider(persisted, pending), "local");

    // 保存并启用成功：持久档位由激活回调落到 openviking。
    persisted = "openviking";
    assert.equal(resolveDisplayedMemoryProvider(persisted, pending), "openviking");
  });
});
