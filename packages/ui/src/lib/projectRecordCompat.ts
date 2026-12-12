import type { ProjectRecord, VirtualProject } from "@zcode/services";

/**
 * UI 读模型仍是 ProjectRecord（项目编辑器/侧栏共用）；上游 v4 服务返回 VirtualProject。
 * 在服务边界做一次字段映射，避免把两套字段名扩散到组件。
 */
export function toProjectRecord(project: VirtualProject): ProjectRecord {
  return {
    projectId: project.id,
    hostId: project.hostId,
    name: project.name,
    defaultName: project.name,
    pinned: project.pinned,
    roots: project.roots.map((root) => ({
      rootPath: root.rootPath,
      position: root.position,
      isPrimary: root.isPrimary,
    })),
  };
}
