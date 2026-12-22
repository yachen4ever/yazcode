import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import {
  findBinary,
  findZCodeAgentRuntimeBinary,
  findZCodeAgentRuntimeNodeBundle,
} from "../src/runtime-tools/providerRuntimeResolver.js";

/**
 * 打包态 Agent runtime 解析隔离（spec：docs/specs/packaged-desktop-cli-isolation.md）。
 *
 * 用真实存在的仓库产物做「cwd 串用」诱饵：打包态必须只命中 resources/glm，dev 态保持原
 * 候选链。所有事实（env / cwd / home / resourcesPath）经参数注入，不改 process.env、
 * process.cwd()、process.platform 等进程级状态，避免污染并行测试。
 */
const REPO_CLI_DIST = "apps/zcode-cli/packages/cli/dist/zcode.cjs";
const REPO_GLM_BINARY = "packages/desktop/bundled-agents";

/** 临时 fixture 目录：after 里统一清理，避免污染 /tmp。 */
const tempDirs: string[] = [];
after(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function factsFor(overrides: {
  repoRoot: string;
  resourcesPath: string;
  isPackaged: boolean;
  exists?: (candidate: string) => boolean;
}) {
  return {
    env: {} as Record<string, string | undefined>,
    isPackaged: overrides.isPackaged,
    platform: process.platform,
    arch: process.arch,
    resourcesPath: overrides.resourcesPath,
    // cwd 故意放在仓库根：dev 的 bundled-agents 与 cwd 向上找到的 dist 都真实存在。
    cwd: overrides.repoRoot,
    homeDir: overrides.repoRoot,
    moduleDir: null,
    exists: overrides.exists,
  };
}

describe("打包态 runtime 解析隔离", () => {
  const repoRoot = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "");
  const resourcesPath = "/app/Resources";
  const packagedBundle = `/app/Resources/glm/zcode.cjs`;

  it("打包态只命中 resources/glm：cwd 的源码 dist 与 bundled-agents 都不参与", () => {
    const facts = factsFor({
      repoRoot,
      resourcesPath,
      isPackaged: true,
      exists: (candidate) => candidate === packagedBundle,
    });
    assert.equal(findZCodeAgentRuntimeNodeBundle(facts), packagedBundle);
    // 原生二进制入口不在 resources（只放了 bundle）→ fail-closed 返回 null，
    // 不回退 cwd bundled-agents 或 ~/.yazcode/server/agents。
    assert.equal(findZCodeAgentRuntimeBinary(facts), null);
  });

  it("打包态随包资源缺失即 null，不回退 cwd / home / GLM_BINARY_PATH", () => {
    const glmEnvPath = `${repoRoot}/${REPO_GLM_BINARY}/linux-x64/glm/zcode-agent`;
    const facts = {
      ...factsFor({ repoRoot, resourcesPath, isPackaged: true }),
      env: { GLM_BINARY_PATH: glmEnvPath },
      // 只让「诱饵」存在：cwd 的 bundled-agents 原生二进制与 dist bundle。
      exists: (candidate: string) =>
        candidate === glmEnvPath ||
        candidate.startsWith(`${repoRoot}/${REPO_GLM_BINARY}`) ||
        candidate === `${repoRoot}/${REPO_CLI_DIST}`,
    };
    assert.equal(findZCodeAgentRuntimeNodeBundle(facts), null);
    assert.equal(findZCodeAgentRuntimeBinary(facts), null);
  });

  it("打包态 findBinary('glm') 跳过 dev 源码入口发现", () => {
    const devMain = `${repoRoot}/apps/zcode-cli/packages/cli/src/main.ts`;
    const facts = {
      ...factsFor({ repoRoot, resourcesPath, isPackaged: true }),
      env: { ZCODE_AGENT_WORKDIR: `${repoRoot}/apps/zcode-cli/packages/cli` },
      exists: (candidate: string) =>
        candidate === devMain || candidate === `${repoRoot}/${REPO_CLI_DIST}`,
    };
    assert.equal(findBinary("glm", facts), null);
  });

  it("无标记（dev/远端）保持原候选链：GLM_BINARY_PATH 与 home 部署仍可命中", () => {
    const homeAgents = `${repoRoot}/.yazcode/server/agents/glm`;
    const facts = {
      ...factsFor({ repoRoot, resourcesPath, isPackaged: false }),
      homeDir: repoRoot,
      env: { GLM_BINARY_PATH: `${repoRoot}/custom/zcode-agent` },
      exists: (candidate: string) =>
        candidate === `${repoRoot}/custom/zcode-agent` ||
        candidate.startsWith(homeAgents) ||
        candidate === `${repoRoot}/${REPO_CLI_DIST}`,
    };
    // 原生入口按 env 显式路径优先（既有语义），不因隔离改动收紧。
    assert.equal(findZCodeAgentRuntimeBinary(facts), `${repoRoot}/custom/zcode-agent`);
  });

  it("dev 态 cwd 的 bundled-agents 仍是有效候选", () => {
    const devBundlePath = `${repoRoot}/bundled-agents/${process.platform}-${process.arch}/glm/zcode.cjs`;
    const facts = factsFor({
      repoRoot,
      resourcesPath,
      isPackaged: false,
      exists: (candidate) => candidate === devBundlePath,
    });
    assert.equal(findZCodeAgentRuntimeNodeBundle(facts), devBundlePath);
  });

  it("真实文件系统：同一套诱饵目录下，打包态命中 resources、dev 态命中 home", async () => {
    const root = await mkdtemp(join(tmpdir(), "zcode-packaged-cli-"));
    tempDirs.push(root);
    const resources = join(root, "Resources");
    const repo = join(root, "repo");
    const home = join(root, "home");
    const files = [
      join(resources, "glm", "zcode.cjs"),
      join(repo, "apps", "zcode-cli", "packages", "cli", "dist", "zcode.cjs"),
      join(home, ".yazcode", "server", "agents", "glm", "zcode.cjs"),
    ];
    for (const file of files) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, "");
    }
    assert.ok(
      files.every((file) => existsSync(file)),
      "fixture files must exist",
    );

    const base = {
      env: {},
      platform: process.platform,
      arch: process.arch,
      resourcesPath: resources,
      cwd: repo,
      homeDir: home,
      moduleDir: null,
    };
    assert.equal(
      findZCodeAgentRuntimeNodeBundle({ ...base, isPackaged: true }),
      files[0],
      "打包态只认 resources/glm",
    );
    // dev 真实进程没有 process.resourcesPath（纯 Node），保持原有 home 部署回退。
    assert.equal(
      findZCodeAgentRuntimeNodeBundle({ ...base, isPackaged: false, resourcesPath: null }),
      files[2],
    );
  });
});
