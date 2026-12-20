import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve as resolvePath } from "node:path";
import {
  ZCODE_AGENT_RUNTIME,
  isPackagedDesktopRuntime,
  sanitizeZCodeRuntimeEnvInPlace,
} from "@zcode/shared";
import { getDataBaseDir, getProviderWorkspaceConfigDir } from "../paths.js";
import { buildRuntimeProcessEnvPatch } from "./runtimeCommandEnv.js";

const ZCODE_AGENT_WORKDIR_ENV = "ZCODE_AGENT_WORKDIR";

/** 返回 provider + workspace 在应用内的专属配置目录路径 */
export function resolveProviderConfigDir(
  _legacyProvider: string,
  _workspacePath: string,
  _workspaceIdentity?: string,
): string {
  return getProviderWorkspaceConfigDir();
}

/** 构建干净的 Node.js 环境，去掉 Electron/GPU 相关变量 */
export function buildCleanEnv(
  provider: string,
  _configDir: string,
  extra?: Record<string, string>,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!value) continue;
    // 过滤掉 Electron 特有的和 GPU 相关的环境变量
    if (key.startsWith("ELECTRON_")) continue;
    if (key.startsWith("ORIGINAL_XDG_")) continue;
    if (key === "NODE_OPTIONS") continue;
    // Bugfix: Windows 下 git bash / WSL 环境会把 SHELL=/usr/bin/bash 注入到 process.env，
    // agent runtime 在 Windows 上用 SHELL 来启动子进程（stdio MCP server），
    // 传入无效的 POSIX shell 路径会导致所有 stdio MCP 启动失败。
    // 不能直接删掉 SHELL，否则 agent 找不到 shell 也会导致 MCP 连接失败。
    // 这里把无效的 POSIX 路径替换为 Windows 原生 shell（优先 ComSpec，回退 cmd.exe）。
    if (key === "SHELL" && process.platform === "win32") {
      const winShell = process.env.ComSpec || "cmd.exe";
      env.SHELL = winShell;
      continue;
    }
    if (key === "GOOGLE_API_KEY") continue;
    env[key] = value;
  }
  // 修复原因：provider/agent runtime 子进程不能默认继承 shell 里的 NODE_ENV、代理或证书变量。
  // 这些运行时输入必须来自 ZCODE_* 显式配置或 app 设置页，避免用户环境污染模型请求和工具子进程。
  sanitizeZCodeRuntimeEnvInPlace(env);
  // Bugfix: Windows 环境变量名大小写不敏感，但 JS 普通对象区分大小写。
  // process.env 枚举时 PATH 通常以 "Path"（title case）出现，
  // 复制到普通对象后，下游 buildRuntimeProcessEnvPatch 按 "PATH"（全大写）查找会得到 undefined，
  // 导致它创建仅含工具路径的 PATH 条目，子进程初始化时 "PATH" 覆盖了 "Path"，
  // 最终 agent 及其子进程丢失整个系统 PATH，无法找到 git / node / cmd 等系统命令。
  // 这里统一把 Path → PATH，保证后续代码使用一致的大写 key。
  if (process.platform === "win32") {
    const nonCanonicalPathKey = Object.keys(env).find(
      (k) => k.toUpperCase() === "PATH" && k !== "PATH",
    );
    if (nonCanonicalPathKey && env[nonCanonicalPathKey]) {
      env.PATH = env[nonCanonicalPathKey]!;
      delete env[nonCanonicalPathKey];
    }
  }
  if (provider === "glm") {
    const glmHome = getDataBaseDir();
    // Bugfix: GLM agent 会把 config/session 产物写到 dataBaseDir 下的 ~/.yazcode/cli。
    // 这里统一把子进程 HOME 切到 dataBaseDir，保证“写入目录”和“运行时读取目录”始终一致。
    env.HOME = glmHome;
    if (process.platform === "win32") {
      env.USERPROFILE = glmHome;
    }
  }
  Object.assign(env, buildRuntimeProcessEnvPatch(env));
  if (extra) Object.assign(env, extra);
  return env;
}

const packagedResourcesPath =
  typeof (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath === "string"
    ? (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath
    : null;

/**
 * Agent runtime 解析事实（可注入，便于单测；默认值取真实进程事实）。
 * 打包态判定只认 ZCODE_DESKTOP_PACKAGED 标记（spec：packaged-desktop-cli-isolation 契约 4），
 * 不依赖 Electron 是否存在——远端 Host 没有该标记，仍走原有候选链。
 */
export interface ZCodeAgentRuntimePathFacts {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly isPackaged: boolean;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  readonly resourcesPath?: string | null;
  readonly cwd: string;
  readonly homeDir: string;
  /** 打包后 CJS bundle 里为 undefined。 */
  readonly moduleDir?: string | null;
  readonly exists?: (candidate: string) => boolean;
}

export function resolveZCodeAgentRuntimePathFacts(
  overrides: Partial<ZCodeAgentRuntimePathFacts> = {},
): ZCodeAgentRuntimePathFacts {
  const env = overrides.env ?? process.env;
  return {
    env,
    isPackaged: overrides.isPackaged ?? isPackagedDesktopRuntime(env),
    platform: overrides.platform ?? process.platform,
    arch: overrides.arch ?? process.arch,
    resourcesPath:
      overrides.resourcesPath === undefined ? packagedResourcesPath : overrides.resourcesPath,
    cwd: overrides.cwd ?? process.cwd(),
    homeDir: overrides.homeDir ?? homedir(),
    moduleDir: overrides.moduleDir === undefined ? import.meta.dirname : overrides.moduleDir,
    exists: overrides.exists,
  };
}

function resolveExistingPath(
  candidates: Array<string | null | undefined>,
  exists: (candidate: string) => boolean = existsSync,
): string | null {
  for (const candidate of candidates) {
    if (candidate && exists(candidate)) {
      return candidate;
    }
  }
  return null;
}

function resolvePlatformScopedBundledAgentRoots(
  facts: ZCodeAgentRuntimePathFacts,
): Array<string | null> {
  const platformKey = `${facts.platform}-${facts.arch}`;
  const cwd = facts.cwd;
  const moduleDir = facts.moduleDir ?? undefined;
  return [
    resolvePath(cwd, "bundled-agents", platformKey),
    resolvePath(cwd, "packages", "desktop", "bundled-agents", platformKey),
    // dev:web 会用 pnpm --filter @zcode/server dev 启动，cwd 落在 packages/server。
    // ZCode Agent 资源可能位于桌面包或仓库根的 bundled-agents/<platform>。
    // 这里统一补齐仓库内所有平台化目录候选，desktop/web/server 共享一套解析链路。
    resolvePath(cwd, "..", "desktop", "bundled-agents", platformKey),
    moduleDir ? resolvePath(moduleDir, "..", "..", "desktop", "bundled-agents", platformKey) : null,
    moduleDir ? resolvePath(moduleDir, "..", "..", "bundled-agents", platformKey) : null,
  ];
}

function resolveLegacyBundledResourceRoots(
  facts: ZCodeAgentRuntimePathFacts,
): Array<string | null> {
  const cwd = facts.cwd;
  const moduleDir = facts.moduleDir ?? undefined;
  return [
    resolvePath(cwd, "bundled-resources"),
    resolvePath(cwd, "packages", "desktop", "bundled-resources"),
    resolvePath(cwd, "..", "desktop", "bundled-resources"),
    moduleDir ? resolvePath(moduleDir, "..", "..", "desktop", "bundled-resources") : null,
    moduleDir ? resolvePath(moduleDir, "..", "..", "bundled-resources") : null,
  ];
}

/**
 * Agent runtime 资产（原生二进制 / JS bundle）的唯一解析入口。
 * Bug 原因：旧实现打包候选之后仍挂着 `~/.yazcode/server/agents`、cwd bundled-agents、
 * bundled-resources 与 GLM_BINARY_PATH，打包应用因此会串用源码仓库或历史远端部署的
 * 旧 CLI。打包态只允许 App 自带 resources，缺失 fail-closed（返回 null）；
 * dev/远端无标记时保持原候选链。
 */
function findZCodeAgentRuntimeResource(
  segments: string[],
  facts: ZCodeAgentRuntimePathFacts,
  binaryEnvVar?: string,
): string | null {
  const exists = facts.exists ?? existsSync;
  const resourcesPath = facts.resourcesPath?.trim();
  const packagedCandidate = resourcesPath
    ? resolvePath(resourcesPath, ZCODE_AGENT_RUNTIME.bundledResourceDir, ...segments)
    : null;

  if (facts.isPackaged) {
    return resolveExistingPath([packagedCandidate], exists);
  }

  const envPath = binaryEnvVar ? facts.env[binaryEnvVar]?.trim() : undefined;
  if (envPath && exists(envPath)) {
    return envPath;
  }

  const platformScopedRoots = resolvePlatformScopedBundledAgentRoots(facts);
  const legacyRoots = resolveLegacyBundledResourceRoots(facts);
  const resourceSegments = [ZCODE_AGENT_RUNTIME.bundledResourceDir, ...segments];
  const candidates = [
    packagedCandidate,
    resolvePath(facts.homeDir, ".yazcode", "server", "agents", ...resourceSegments),
    ...platformScopedRoots.map((root) =>
      root ? resolvePath(root, ZCODE_AGENT_RUNTIME.bundledResourceDir, ...segments) : null,
    ),
    ...legacyRoots.map((root) => (root ? resolvePath(root, ...resourceSegments) : null)),
  ];
  return resolveExistingPath(candidates, exists);
}

export function findZCodeAgentRuntimeBinary(
  facts: ZCodeAgentRuntimePathFacts = resolveZCodeAgentRuntimePathFacts(),
): string | null {
  return findZCodeAgentRuntimeResource(
    ZCODE_AGENT_RUNTIME.resolveEntrySegments(facts.platform),
    facts,
    // 打包态不消费 GLM_BINARY_PATH：用户 shell 残留或旧配置不得顶替随包运行时。
    ZCODE_AGENT_RUNTIME.binaryEnvVar,
  );
}

/**
 * 查找 agent 的 JS bundle（resources/glm/zcode.cjs）。
 * 桌面打包态用 app 内置的 Electron Node runtime 直接执行这个 bundle，不再随包内置独立 Node 二进制。
 * 候选目录与 findZCodeAgentRuntimeBinary 平行，只是入口换成平台无关的 nodeBundleEntryFile。
 * 不查 GLM_BINARY_PATH——那个 env 指向原生二进制，语义不同。
 */
export function findZCodeAgentRuntimeNodeBundle(
  facts: ZCodeAgentRuntimePathFacts = resolveZCodeAgentRuntimePathFacts(),
): string | null {
  return findZCodeAgentRuntimeResource(ZCODE_AGENT_RUNTIME.resolveNodeBundleSegments(), facts);
}

/** 根据 provider 查找对应 binary 路径 */
export function findBinary(
  provider: string,
  facts: ZCodeAgentRuntimePathFacts = resolveZCodeAgentRuntimePathFacts(),
): string | null {
  if (provider !== "glm") {
    return null;
  }
  // 打包态跳过 dev 源码入口发现：ZCODE_AGENT_WORKDIR/cwd 相邻目录不得把源码 CLI
  // 塞进随包运行时（spec：packaged-desktop-cli-isolation 契约 4）。
  if (!facts.isPackaged) {
    // GLM 开发态：ZCODE_AGENT_WORKDIR 或相邻目录发现，返回源码入口路径作为 "binary"
    const devEntry = findGlmDevEntry(facts.env, facts.cwd);
    if (devEntry) {
      return devEntry.agentPath;
    }
  }
  return findZCodeAgentRuntimeBinary(facts);
}

/**
 * GLM 开发态源码入口发现。
 * 优先读取 ZCODE_AGENT_WORKDIR。
 * 未设置时在 cwd 相邻目录查找 zcode-cli / glm。
 */
interface GlmDevEntry {
  workdir: string;
  entryArg: string;
  agentPath: string;
}

function resolveGlmDevEntry(
  workdir: string,
  exists: (candidate: string) => boolean = existsSync,
): GlmDevEntry | null {
  const candidates = [
    ["packages", "cli", "src", "main.ts"],
    ["src", "cli.ts"],
  ];
  for (const segments of candidates) {
    const agentPath = resolvePath(workdir, ...segments);
    if (exists(agentPath)) {
      return {
        workdir,
        entryArg: segments.join("/"),
        agentPath,
      };
    }
  }
  return null;
}

function findGlmDevEntry(
  env: Readonly<Record<string, string | undefined>> = process.env,
  cwd: string = process.cwd(),
  exists: (candidate: string) => boolean = existsSync,
): GlmDevEntry | null {
  const workdir = env[ZCODE_AGENT_WORKDIR_ENV]?.trim();
  if (workdir) {
    const entry = resolveGlmDevEntry(workdir, exists);
    if (entry) {
      return entry;
    }
  }
  // Bugfix: desktop dev 进程的 cwd 是 packages/desktop，旧逻辑只查 cwd 的父级，
  // 会误找 packages/zcode-cli，而不是仓库旁边的 ../zcode-cli。这里先向上定位仓库根，
  // 再按“仓库相邻目录”发现本地 GLM 源码，同时保留 cwd 相邻目录作为非 monorepo 兜底。
  const repoRoot = findWorkspaceRoot(cwd, exists);
  const anchorDirs = [repoRoot, cwd].filter((anchor): anchor is string => Boolean(anchor));
  // 历史研发目录会意外抢占发行入口；自定义目录统一由 ZCODE_AGENT_WORKDIR 显式指定。
  const candidates = ["zcode-cli", "glm"];
  const seen = new Set<string>();
  for (const anchorDir of anchorDirs) {
    for (const name of candidates) {
      const candidate = resolvePath(anchorDir, "..", name);
      if (seen.has(candidate)) {
        continue;
      }
      seen.add(candidate);
      const entry = resolveGlmDevEntry(candidate, exists);
      if (entry) {
        return entry;
      }
    }
  }
  return null;
}

function findWorkspaceRoot(
  startDir: string,
  exists: (candidate: string) => boolean = existsSync,
): string | null {
  let current = resolvePath(startDir);
  while (true) {
    if (exists(resolvePath(current, "pnpm-workspace.yaml"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}
