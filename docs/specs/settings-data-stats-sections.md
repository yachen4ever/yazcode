# Spec：设置「数据与统计」分区与归档入口

> **背景（2026-12-30 修复）**：26.6.0 重基线时，`settingsPageConfig.ts` 的冲突处理误删了上游
> v4.0.0 已有的 `projects` / `archives` / `shares` 三个 section；`f44da1bf5` 删除
> `officialServices` 分区后，「数据与统计」只剩 `dataSync` / `usage`，导致归档管理（已归档
> 会话的唯一全局入口）不可达。本修复只恢复这三个入口；上游 v4.2.0 新增的 Worktrees
> 设置页另行移植。

## 行为规则

1. 设置 → 数据与统计在桌面端按顺序包含：`数据同步`（仅桌面）、`使用统计`、`项目管理`、
   `归档管理`、`分享管理`（仅桌面）。
2. `projects` 与 `archives` 对所有视图可用；`shares` 属于桌面专属设置页，Web/手机远控不显示。
   可见性仍由 `isSettingsSectionAvailable` 统一判定。
3. `archives` 必须能经设置侧栏与设置搜索进入，并渲染 `TaskAutoArchiveSettings` +
   `ArchiveManagement`；已归档会话事实源仍是 Host `tasks-index`，侧栏默认过滤 archived
   不代表数据被删除。
4. 不改变归档/项目管理/分享管理的状态 owner、服务接口与交互，仅恢复设置 section 注册。

## 验收场景

1. `createSettingsPageConfig({ isDesktop: true })` 的 `dataAndStats` 组依次包含
   `dataSync`、`usage`、`projects`、`archives`、`shares`；`isDesktop: false` 时导航不显示
   `dataSync` 与 `shares`，但保留 `projects` / `archives`。
2. 设置 → 数据与统计 → 归档管理可打开，能看到已归档会话、自动归档设置并提供筛选/取消归档/
   删除入口。
3. 设置搜索「自动归档」能跳转到 `archives` 分区；`pnpm typecheck`、`pnpm lint`、
   `pnpm architecture:check --changed` 通过。
