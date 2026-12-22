/**
 * 桌面打包态 Agent runtime 路径解析纯函数（electron-free，可直测）。
 * 契约见 docs/specs/packaged-desktop-cli-isolation.md：
 * 打包态唯一来源 = App 自带 resources/<bundledResourceDir>/<entry>，缺失 fail-closed；
 * dev 态保留原有的 cwd / import.meta.dirname 多候选链（dev 启动入口不同导致资源根漂移）。
 * 打包态标记同文件统一处理：先无条件删除继承值，再仅由打包态写回 "1"。
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ZCODE_AGENT_RUNTIME, ZCODE_DESKTOP_PACKAGED_ENV_KEY } from "@zcode/shared";

export interface DesktopAgentRuntimePathFacts {
  readonly isPackaged: boolean;
  readonly platform: NodeJS.Platform;
  /** `<platform>-<arch>`，与 extraResources 的 `bundled-agents/<key>/...` 目录一致。 */
  readonly platformKey: string;
  readonly resourcesPath?: string;
  readonly cwd: string;
  /** 打包后的 CJS bundle 里为 undefined。 */
  readonly moduleDir?: string;
  /** 测试注入；默认 existsSync。 */
  readonly exists?: (candidate: string) => boolean;
}

/**
 * 打包态候选只有 `process.resourcesPath` 一份。
 * Bug 原因：旧实现打包候选之后仍挂着 cwd/import.meta.dirname 候选，打包应用从源码仓库
 * 目录启动时会先命中 cwd 里的 bundled-agents 或旧产物，串用不同版本的 Agent runtime。
 */
export function resolvePackagedZCodeAgentBinaryCandidates(
  facts: DesktopAgentRuntimePathFacts,
): string[] {
  const resourcesPath = facts.resourcesPath?.trim();
  if (!resourcesPath) {
    return [];
  }
  return [
    join(
      resourcesPath,
      ZCODE_AGENT_RUNTIME.bundledResourceDir,
      ...ZCODE_AGENT_RUNTIME.resolveEntrySegments(facts.platform),
    ),
  ];
}

/**
 * dev 态候选链保持原顺序：cwd（两种启动 cwd）→ import.meta.dirname 相对目录。
 * Bug 原因：desktop 开发态的启动 cwd 可能是 packages/desktop，也可能是仓库根，
 * 旧实现只按 import.meta.dirname 推导，dev/构建/重启入口不同就会资源解析漂移。
 */
export function resolveDevZCodeAgentBinaryCandidates(
  facts: DesktopAgentRuntimePathFacts,
): string[] {
  const runtime = ZCODE_AGENT_RUNTIME;
  const entrySegments = runtime.resolveEntrySegments(facts.platform);
  const candidates = [
    join(
      facts.cwd,
      "bundled-agents",
      facts.platformKey,
      runtime.bundledResourceDir,
      ...entrySegments,
    ),
    join(
      facts.cwd,
      "packages",
      "desktop",
      "bundled-agents",
      facts.platformKey,
      runtime.bundledResourceDir,
      ...entrySegments,
    ),
  ];
  if (facts.moduleDir) {
    candidates.push(
      join(
        facts.moduleDir,
        "../../bundled-agents",
        facts.platformKey,
        runtime.bundledResourceDir,
        ...entrySegments,
      ),
    );
  }
  return candidates;
}

/** 按运行形态选择候选链：打包态只认 resourcesPath，dev 态保持原有顺序。 */
export function findBundledZCodeAgentBinaryPath(
  facts: DesktopAgentRuntimePathFacts,
): string | undefined {
  const exists = facts.exists ?? existsSync;
  const candidates = facts.isPackaged
    ? resolvePackagedZCodeAgentBinaryCandidates(facts)
    : resolveDevZCodeAgentBinaryCandidates(facts);
  return candidates.find((candidate) => exists(candidate));
}

/**
 * 宿主进程打包态标记的权威写入点（spec：packaged-desktop-cli-isolation 契约 2）。
 * Host env 先无条件删除继承值——用户 shell / launchctl / dotenv 残留的同名键不得
 * 让 dev 应用或旧版打包应用误开隔离；再仅在打包态写回 "1"。
 */
export function applyDesktopPackagedMarkerToHostEnv(
  hostEnv: Record<string, string | undefined>,
  options: { readonly isPackaged: boolean },
): void {
  delete hostEnv[ZCODE_DESKTOP_PACKAGED_ENV_KEY];
  if (options.isPackaged) {
    hostEnv[ZCODE_DESKTOP_PACKAGED_ENV_KEY] = "1";
  }
}
