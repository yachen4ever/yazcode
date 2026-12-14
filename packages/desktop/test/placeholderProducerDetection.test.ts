import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  hasWindowsComputerUseHelperContract,
  isRealComputerUseProducerInstalled,
  readComputerUseProducer,
} from "../scripts/computer-use-producer.mjs";
import { stageDevCuaPluginRuntime } from "../../../scripts/stage-dev-cua-plugin-runtime.mjs";

const roots: string[] = [];

function createWorkspace(cuaManifest: Record<string, unknown> | null) {
  const root = mkdtempSync(join(tmpdir(), "zcode-cua-producer-"));
  roots.push(root);
  const desktopRoot = join(root, "packages", "desktop");
  mkdirSync(desktopRoot, { recursive: true });
  if (cuaManifest) {
    const cuaDir = join(root, "node_modules", "@zcode", "zcode-cua");
    mkdirSync(cuaDir, { recursive: true });
    writeFileSync(join(cuaDir, "package.json"), JSON.stringify(cuaManifest));
  }
  return desktopRoot;
}

afterEach(() => {
  while (roots.length) rmSync(roots.pop()!, { recursive: true, force: true });
});

describe("Computer Use producer detection", () => {
  it("真实 producer：已安装且未声明占位", () => {
    const desktopRoot = createWorkspace({ name: "@zcode/zcode-cua", version: "0.6.4" });
    expect(readComputerUseProducer({ desktopPackageRoot: desktopRoot })).toMatchObject({
      installed: true,
      placeholder: false,
    });
    expect(isRealComputerUseProducerInstalled({ desktopPackageRoot: desktopRoot })).toBe(true);
  });

  it("开源占位包：声明 zcodeCuaPlaceholder 时不算真实 producer", () => {
    const desktopRoot = createWorkspace({ name: "@zcode/zcode-cua", zcodeCuaPlaceholder: true });
    expect(readComputerUseProducer({ desktopPackageRoot: desktopRoot })).toMatchObject({
      installed: true,
      placeholder: true,
    });
    expect(isRealComputerUseProducerInstalled({ desktopPackageRoot: desktopRoot })).toBe(false);
  });

  it("Windows helper 只认 zcodeCuaRuntime 契约：真实 producer 无契约时跳过（本仓 JS runtime）", () => {
    const desktopRoot = createWorkspace({ name: "@zcode/zcode-cua", version: "0.6.3" });
    expect(isRealComputerUseProducerInstalled({ desktopPackageRoot: desktopRoot })).toBe(true);
    expect(hasWindowsComputerUseHelperContract({ desktopPackageRoot: desktopRoot })).toBe(false);
  });

  it("声明合法 zcodeCuaRuntime 契约时 Windows helper 才准备", () => {
    const desktopRoot = createWorkspace({
      name: "@zcode/zcode-cua",
      version: "0.6.6",
      zcodeCuaRuntime: {
        schema: 1,
        windows: { entry: "windows/entry.mjs", nativeAddon: "windows/helper.node" },
      },
    });
    expect(hasWindowsComputerUseHelperContract({ desktopPackageRoot: desktopRoot })).toBe(true);
    const placeholderRoot = createWorkspace({
      name: "@zcode/zcode-cua",
      zcodeCuaPlaceholder: true,
      zcodeCuaRuntime: {
        schema: 1,
        windows: { entry: "windows/entry.mjs", nativeAddon: "windows/helper.node" },
      },
    });
    expect(hasWindowsComputerUseHelperContract({ desktopPackageRoot: placeholderRoot })).toBe(
      false,
    );
  });

  it("未安装任何 producer 时不算真实 producer", () => {
    const desktopRoot = createWorkspace(null);
    expect(readComputerUseProducer({ desktopPackageRoot: desktopRoot }).installed).toBe(false);
    expect(isRealComputerUseProducerInstalled({ desktopPackageRoot: desktopRoot })).toBe(false);
  });

  it("占位包下 dev 插件运行时暂存直接跳过，不要求 sharp 与插件清单", () => {
    const desktopRoot = createWorkspace({ name: "@zcode/zcode-cua", zcodeCuaPlaceholder: true });
    expect(
      stageDevCuaPluginRuntime({
        env: { ZCODE_CUA_DEV_MODE: "1" },
        desktopPackageRoot: desktopRoot,
        pluginRoot: join(desktopRoot, "missing-plugin"),
      }),
    ).toEqual([]);
  });
});
