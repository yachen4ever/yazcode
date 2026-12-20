import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPackagedDesktopRuntime, ZCODE_DESKTOP_PACKAGED_ENV_KEY } from "@zcode/shared";
import {
  applyDesktopPackagedMarkerToHostEnv,
  findBundledZCodeAgentBinaryPath,
} from "../src/main/desktopAgentRuntimePaths.js";

/**
 * 桌面打包态标记与 Agent 二进制候选隔离（spec：docs/specs/packaged-desktop-cli-isolation.md）。
 * 纯函数注入 facts，不触碰 app.isPackaged / process.env / cwd / process.platform。
 */
const platformKey = `${process.platform}-${process.arch}`;
const binaryName = process.platform === "win32" ? "zcode-agent.exe" : "zcode-agent";
const resourcesBinary = `/app/Resources/glm/${binaryName}`;
const cwdBinary = `/repo/bundled-agents/${platformKey}/glm/${binaryName}`;
const moduleDirBinary = `/repo/packages/desktop/bundled-agents/${platformKey}/glm/${binaryName}`;

describe("isPackagedDesktopRuntime", () => {
  it('只有严格 "1" 为真', () => {
    assert.equal(isPackagedDesktopRuntime({ [ZCODE_DESKTOP_PACKAGED_ENV_KEY]: "1" }), true);
    for (const value of ["0", "true", "yes", "on", "", "1x"]) {
      assert.equal(
        isPackagedDesktopRuntime({ [ZCODE_DESKTOP_PACKAGED_ENV_KEY]: value }),
        false,
        `value=${JSON.stringify(value)}`,
      );
    }
    assert.equal(isPackagedDesktopRuntime({}), false);
  });
});

describe("applyDesktopPackagedMarkerToHostEnv", () => {
  it("dev 态删除继承的伪造标记", () => {
    const env: Record<string, string | undefined> = {
      [ZCODE_DESKTOP_PACKAGED_ENV_KEY]: "1",
      PATH: "/usr/bin",
    };
    applyDesktopPackagedMarkerToHostEnv(env, { isPackaged: false });
    assert.equal(env[ZCODE_DESKTOP_PACKAGED_ENV_KEY], undefined);
    assert.equal(env.PATH, "/usr/bin");
  });

  it('打包态覆盖继承值为 "1"，其它键不动', () => {
    const env: Record<string, string | undefined> = {
      [ZCODE_DESKTOP_PACKAGED_ENV_KEY]: "0",
      HOME: "/home/u",
    };
    applyDesktopPackagedMarkerToHostEnv(env, { isPackaged: true });
    assert.equal(env[ZCODE_DESKTOP_PACKAGED_ENV_KEY], "1");
    assert.equal(env.HOME, "/home/u");
  });
});

describe("findBundledZCodeAgentBinaryPath", () => {
  it("打包态只查 resourcesPath：命中包内路径", () => {
    assert.equal(
      findBundledZCodeAgentBinaryPath({
        isPackaged: true,
        platform: process.platform,
        platformKey,
        resourcesPath: "/app/Resources",
        cwd: "/repo",
        moduleDir: "/repo/packages/desktop/src/main",
        exists: (candidate) =>
          candidate === resourcesBinary || candidate === cwdBinary || candidate === moduleDirBinary,
      }),
      resourcesBinary,
    );
  });

  it("打包态包内缺失返回 undefined，不回退 cwd / 导入目录候选", () => {
    assert.equal(
      findBundledZCodeAgentBinaryPath({
        isPackaged: true,
        platform: process.platform,
        platformKey,
        resourcesPath: "/app/Resources",
        cwd: "/repo",
        moduleDir: "/repo/packages/desktop/src/main",
        exists: (candidate) => candidate === cwdBinary || candidate === moduleDirBinary,
      }),
      undefined,
    );
  });

  it("dev 态保留 cwd / 导入目录候选链", () => {
    assert.equal(
      findBundledZCodeAgentBinaryPath({
        isPackaged: false,
        platform: process.platform,
        platformKey,
        resourcesPath: "/app/Resources",
        cwd: "/repo",
        moduleDir: "/repo/packages/desktop/src/main",
        exists: (candidate) => candidate === cwdBinary,
      }),
      cwdBinary,
    );
  });
});
