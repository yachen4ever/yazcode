import type { ProjectRecord } from "./projectRepository.js";

/**
 * 远程单 root 策略（docs/specs/multi-root-projects.md「远程边界（P4）」）。
 *
 * 原样移植自上游 ZCodium packages/services/src/project-storage/remote-policy.ts
 * （接线提交 b0de1476）：两个纯断言函数逐行保留，仅类型导入从上游 VirtualProject
 * （contract.js）改指本仓 ProjectRecord——结构性兼容，policy 只读 roots[].rootPath。
 * 零运行时依赖不变（编译后无 import）。
 */

/** 远端限制必须依据持库宿主，不能让请求中的 hostId 或 addMissingRoot 绕过。 */
export function assertRemoteProjectRoots(
  ownerHostId: string | undefined,
  roots: readonly string[],
  previous?: ProjectRecord,
): void {
  if (!ownerHostId || ownerHostId === "local") return;
  if (roots.length !== 1) throw new Error("project.remote-single-root-required");
  if (previous && (previous.roots.length !== 1 || previous.roots[0]?.rootPath !== roots[0]))
    throw new Error("project.remote-root-immutable");
}

/**
 * 新建、移动和恢复共用约束；固定执行配置也不能给远端会话增加第二个目录。
 * cwd 只能是项目 root，或者该 root 映射到任务受管 worktree 后的路径（docs/git/worktree.md §6.6.1、§3.13）：
 * `<worktreeRoot>/<root 相对源仓库的路径>`。worktree 中的路径由 Host 在预留时写入，这里只核对它确实
 * 位于该任务的 worktree 根内，不接受其他目录。
 */
export function assertRemoteTaskDirectories(
  ownerHostId: string | undefined,
  project: ProjectRecord | null | undefined,
  workspacePath: string,
  additionalDirectories: readonly string[] = [],
  worktreeRoot?: string | null,
): void {
  if (!ownerHostId || ownerHostId === "local") return;
  if (!project) throw new Error("project.remote-project-required");
  assertRemoteProjectRoots(
    ownerHostId,
    project.roots.map((root) => root.rootPath),
  );
  if (additionalDirectories.length) throw new Error("project.remote-single-root-required");
  if (project.roots[0]?.rootPath === workspacePath) return;
  // 本模块被根 barrel 值导出到 renderer 模块图，不能引入 node:path（browserSafeBarrel 守卫）；
  // 用纯字符串判定 workspacePath 是否位于 worktreeRoot 内（等价于 relative 不含 .. 且非绝对路径）。
  if (worktreeRoot && isPathWithin(worktreeRoot, workspacePath)) return;
  throw new Error("project.cwd-not-in-roots");
}

function isPathWithin(parent: string, candidate: string): boolean {
  const normalize = (value: string) => value.replaceAll("\\", "/").replace(/\/+$/u, "");
  const normalizedParent = normalize(parent);
  const normalizedCandidate = normalize(candidate);
  if (normalizedCandidate === normalizedParent) return true;
  const prefix = normalizedParent.endsWith("/") ? normalizedParent : `${normalizedParent}/`;
  return normalizedCandidate.startsWith(prefix) && normalizedCandidate.length > prefix.length;
}

/**
 * 本仓新增口径（上游按仓储属主 ownerHostId 判远端，本仓按项目行 host_id 承载远端
 * 事实）：undefined/空串/"local" 即本地（不约束），其余即远端。服务与 UI 复用
 * 这一个判定，不得各自手写口径。
 */
export function isRemoteProjectHostId(hostId: string | null | undefined): boolean {
  const normalized = hostId?.trim();
  return Boolean(normalized) && normalized !== "local";
}
