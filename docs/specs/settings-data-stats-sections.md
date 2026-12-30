# Spec：设置「数据与统计」分区与 Worktrees 管理入口

> **背景**：26.6.0 重基线时，`settingsPageConfig.ts` 的冲突处理误删了上游 v4.0.0 已有的
> `projects` / `archives` / `shares` 三个 section；`f44da1bf5` 删除 `officialServices` 分区后，
> 「数据与统计」只剩 `dataSync` / `usage`，导致归档管理（已归档会话的唯一全局入口）不可达。
> 2026-12-30 先恢复这三个入口；本次继续补齐上游 v4.2.0 新增的设备级「设置 › Worktrees」分页。

## 行为规则

1. 设置 → 数据与统计在桌面端按顺序包含：`数据同步`（仅桌面）、`使用统计`、`项目管理`、
   `Worktrees`（仅桌面）、`归档管理`、`分享管理`（仅桌面）。
2. `projects` 与 `archives` 对所有视图可用；`dataSync`、`shares`、`worktrees` 属于桌面专属
   设置页，Web/手机远控不显示。可见性仍由 `isSettingsSectionAvailable` 统一判定。
3. `archives` 必须能经设置侧栏与设置搜索进入，并渲染 `TaskAutoArchiveSettings` +
   `ArchiveManagement`；已归档会话事实源仍是 Host `tasks-index`，侧栏默认过滤 archived
   不代表数据被删除。
4. `worktrees` 分区（仅桌面）渲染 `WorktreesSettingsSection`：设备选择复用 `settings-scope`
   的设备 Scope（只选设备、不提供项目 Scope），列表、占用空间、异步删除与删除记录只读所选
   设备 Host 的 `IManagedWorktreeInventoryService`（通道 `managed-worktree-inventory`）。
   本地设备读本机 Window Host；远端设备经该设备的 source-settings attachment 读远端 Core，
   远端未声明 `managedWorktrees` 能力时显示"该设备的版本不支持"（`worktree.unsupported-device`）。
5. 项目菜单 › `Worktrees` 只在本机或 Source Server 项目的桌面端显示；点击后设置
   `setPendingSettingsSectionIntent("worktrees", { worktreesTarget })` 并打开设置 tab，
   预选项目所在设备与该项目。旧的 project-scoped `ManagedWorktreesDialog` 不再保留，
   其列表/删除/清理入口统一收敛到设置页；项目下"创建中"行复用项目新建任务路径打开草稿。
6. 受管 worktree 目录布局沿用本仓数据根：`<dataBaseDir>/.yazcode/worktrees/<bucket>/<name>`，
   不随上游改回 `.zcode`。现有 worktree 创建、fork（含带入改动）、在当前 worktree 中分叉、
   删除租约与不带改动任务的删除边界保持可用；服务端不再以"仅本地 Host"拒绝，远端 Core
   与本地 Window Host 运行同一实现。
7. 创建/删除活动的退出保护与远端停止/重启提示：本机 Host 向 main 上报
   `HostQuitBlocker`（`worktree-creating` / `worktree-removing` 计数）；Source Server Core
   把进行中的 worktree 操作列入运行中任务清单（`SourceServerRunningTask` 联合），远端
   update/stop/restart 确认与强制更新 UI 同时展示会话与 worktree 操作。

## 验收场景

1. `createSettingsPageConfig({ isDesktop: true })` 的 `dataAndStats` 组依次包含
   `dataSync`、`usage`、`projects`、`worktrees`、`archives`、`shares`；`isDesktop: false` 时
   导航不显示 `dataSync`、`worktrees` 与 `shares`，但保留 `projects` / `archives`。
2. 设置 → 数据与统计 → 归档管理可打开，能看到已归档会话、自动归档设置并提供筛选/取消归档/
   删除入口。
3. 设置 → 数据与统计 → Worktrees 在桌面端可打开：设备菜单可选本机与在线远端设备；列表按
   项目分组、支持项目筛选与刷新、逐行计算占用空间与总数合计，并提供打开任务、在编辑器中
   打开/文件管理器显示/复制路径、删除确认与"移除记录"；删除按异步状态显示"删除中/删除失败"。
4. 项目菜单 › Worktrees 能跳转到设置页并预选对应设备与项目；Web/手机远控不显示 Worktrees
   设置分区与项目菜单入口；`.yazcode` 数据根与现有 worktree 创建/分叉行为不变。
5. 设置搜索「自动归档」能跳转到 `archives` 分区；`pnpm typecheck`、`pnpm lint`、
   `pnpm fmt:check`、`pnpm i18n:check`、`pnpm architecture:check --changed` 通过。
