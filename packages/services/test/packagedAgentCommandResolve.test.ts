import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveDefaultZCodeAgentCommand } from "../src/zcode-agent/zcodeAgentProcessManager.js";

/**
 * 打包态 Agent 命令解析隔离（spec：docs/specs/packaged-desktop-cli-isolation.md 契约 5）。
 *
 * 诱饵用真实仓库布局：仓库根含 apps/zcode-cli/packages/cli/dist/zcode.cjs 与
 * bundled-agents，home 指向同一目录模拟 ~/.yazcode/server/agents 历史部署。
 * 事实经参数注入，不修改 process.env / cwd / versions。
 */
const repoRoot = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "");
const distEntry = `${repoRoot}/apps/zcode-cli/packages/cli/dist/zcode.cjs`;
const homeBundle = `${repoRoot}/.yazcode/server/agents/glm/zcode.cjs`;
const resourcesBundle = "/app/Resources/glm/zcode.cjs";

function baseFacts(overrides: {
  isPackaged: boolean;
  exists: (candidate: string) => boolean;
  env?: Record<string, string | undefined>;
  hasElectronRuntime?: boolean;
}) {
  return {
    env: overrides.env ?? {},
    isPackaged: overrides.isPackaged,
    cwd: repoRoot,
    execPath: "/app/Electron Helper",
    hasElectronRuntime: overrides.hasElectronRuntime ?? true,
    // 随包资源与 home 都显式注入：home 指向仓库根，模拟 ~/.yazcode 历史部署诱饵。
    resourcesPath: "/app/Resources",
    homeDir: repoRoot,
    exists: overrides.exists,
  };
}

const context = { workspacePath: "/work/project", workspaceKey: "/work/project" } as const;

describe("打包态命令解析隔离", () => {
  it("打包态只走 Electron runtime 跑 resources/glm/zcode.cjs", () => {
    const facts = baseFacts({
      isPackaged: true,
      exists: (candidate) =>
        candidate === distEntry || candidate === homeBundle || candidate === resourcesBundle,
    });
    const command = resolveDefaultZCodeAgentCommand(context, facts);
    assert.deepEqual(command, {
      command: facts.execPath,
      args: [resourcesBundle, "app-server", "--stdio"],
      storagePreparationEntry: resourcesBundle,
      cwd: "/work/project",
      env: { ELECTRON_RUN_AS_NODE: "1" },
      supportsStorageStartup: true,
    });
  });

  it("打包态随包资源缺失返回 null：不回退 cwd 源码产物或 ~/.yazcode 已部署 bundle", () => {
    const facts = baseFacts({
      isPackaged: true,
      exists: (candidate) => candidate === distEntry || candidate === homeBundle,
    });
    assert.equal(resolveDefaultZCodeAgentCommand(context, facts), null);
  });

  it("打包态无 Electron runtime（远端 Host）同样不回退，返回 null", () => {
    const facts = baseFacts({
      isPackaged: true,
      hasElectronRuntime: false,
      exists: () => true,
    });
    assert.equal(resolveDefaultZCodeAgentCommand(context, facts), null);
  });

  it("dev 态保持原顺序：cwd 源码 dist 先于 Electron runtime 命中", () => {
    const facts = baseFacts({
      isPackaged: false,
      exists: (candidate) => candidate === distEntry || candidate === resourcesBundle,
    });
    const command = resolveDefaultZCodeAgentCommand(context, facts);
    assert.equal(command?.command, facts.execPath);
    assert.deepEqual(command?.args, [distEntry, "app-server", "--stdio"]);
    assert.equal(command?.supportsStorageStartup, true);
  });

  it("dev 态无 cwd 产物时落到已部署 native binary 兜底", () => {
    const deployedBinary = `${repoRoot}/.yazcode/server/agents/glm/zcode-agent`;
    const facts = baseFacts({
      isPackaged: false,
      exists: (candidate) => candidate === deployedBinary,
    });
    const command = resolveDefaultZCodeAgentCommand(context, facts);
    assert.equal(command?.command, deployedBinary);
    assert.equal(command?.supportsStorageStartup, undefined);
  });

  it("ZCODE_AGENT_SERVER_COMMAND 显式覆盖在打包态仍然最高优先级", () => {
    const facts = baseFacts({
      isPackaged: true,
      env: {
        ZCODE_AGENT_SERVER_COMMAND: "/custom/agent",
        ZCODE_AGENT_SERVER_ARGS_JSON: JSON.stringify(["app-server", "--stdio"]),
      },
      exists: () => false,
    });
    const command = resolveDefaultZCodeAgentCommand(context, facts);
    assert.deepEqual(command, {
      command: "/custom/agent",
      args: ["app-server", "--stdio"],
      cwd: "/work/project",
    });
  });
});
