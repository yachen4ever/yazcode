# 任务库启动完整性与数据目录迁移恢复（#105 / 上游 #100 A+B）

## 目标与口径

- 任务索引 SQLite（`tasks-index.sqlite`）启动时只做无损校验：只有明确可重建的普通二级索引缺项才在原库上 `REINDEX`；其他损坏 fail-closed，保留原文件，不替换、不备份、不清空。
- 数据目录迁移（`.yazcode` 命名空间）先写迁移 receipt、校验源与目标、按统一事务提交指针；中断、目标损坏、源符号链接/文件替换等一律 fail-closed 或要求用户确认。
- 本仓适配：保留 `.yazcode` / `ZCODE_DATA_BASE_DIR` / `migrateLegacyZCodeDataRoot`；旧根复制排除 sqlite 与 `.data-directory-migration.jsonl*`（含 `.recovery-*`）；不引入上游 `unarchived_at`/`0011_task_unarchived_at`（本仓 0011 已用于 `legacy-yazcode-projects.ts`）。

## A：启动完整性校验与索引修复

1. **WAL 证据（开库前）**：`tasksStorageWorker` 在任何 SQLite 打开前调用 `hasTasksIndexWalFrames`：
   - `-wal` 不存在或 <=32 字节为无帧；
   - 主库缺失/0 字节报错（避免把断开 WAL 接到空库）；pageSize 需 512..65536 且 2 的幂；有完整帧返回 true。
2. **只修白名单普通二级索引**：`checkTasksIndexIntegrity` 在写事务中执行 `PRAGMA integrity_check(64)`；只接受 15 个已发布普通非唯一显式二级索引的 `row N missing from index X` / `wrong # of entries in index X`（wrong # 必须伴随同索引 missing）；`REINDEX` 后 `total_changes()` 不变、完整性复查与 `foreign_key_check` 通过才提交。未知诊断、主表 b-tree 损坏、诊断截断、唯一/未知索引一律 fail-closed。
3. **启动重试门**：`prepareTasksIndexStorage(path, onProgress, settings, integrity)`：
   - `"wal"`：先校验修复再进入原准备流程；
   - `"checked"`：迁移记录已校验，不二次修复；
   - `"unchecked"`：仅当尚无维护/迁移写入且原生错误为 SQLITE_CORRUPT/NOTADB 时，校验修复后重试一次；其余原样抛错。
   - 白名单必须与本仓实际 schema 索引一致：当前 15 个索引与 `tasksDatabase`/`project-storage` 发布索引匹配（`idx_off_peak_bound_active` 等唯一索引不参与）。
4. 正常启动（无 WAL/无 receipt）不遍历全库、不 REINDEX、不产生额外文件。

## B：数据目录迁移凭据、校验与恢复

1. **迁移 receipt**：目标根 `.data-directory-migration.jsonl`（JSONL 单调事件 `begin`/`recover`/`create`/`own`/`seal`/`complete`）。启动时 `verifyDataDirectoryMigrationOnStartup` 在设置锁内校验 receipt、bootstrap 指针（含 `dataDirectorySelectionId` 代数）与目标库身份/完整性；通过后清理 receipt（清理失败不降级）；损坏目标仅在确认回调成功后进入恢复。
2. **复制与快照**：`copyDataDirectory`：
   - 拒绝符号链接/junction、非法相对文件名、路径重叠；源文件逐字节 SHA-256 校验；
   - 排除 `setting.json*`、receipt*、`tasks-index.sqlite*`（数据库单独走 SQLite `backup` 唯一快照，不复制 sidecar）、内置模型刷新临时文件；
   - 目标已有文件**不覆盖**并记录 `existing`；目标已有合法 `tasks-index.sqlite` **保留不合并**；
   - 提交指针时 `BEGIN IMMEDIATE` + `PRAGMA data_version` + 同步原子替换 `setting.json`（`runRename`），并写 `dataDirectorySelectionId`（普通设置写入保留该字段）。
3. **坏目标确认恢复**：目标库损坏时抛 `CorruptDataDirectoryTarget`；未确认返回 `DATA_BASE_DIR_MIGRATION_CORRUPT` 且路径/原件不变；确认后把坏库整组（主库 + `-wal/-shm/-journal`）用硬链接移入同卷 `.data-directory-migration.jsonl.recovery-<id>/`，保留原字节；然后生成源库快照。
4. **磁盘占用与产品语义**：源库快照为目标目录一份完整 DB 大小；recovery 目录硬链接不复制整库但保留旧块占用；**当前不自动清理/无轮转/无保留上限**，需人工或后续策略处理；目标合法库保留不覆盖不合并。
5. **Windows 约束**：依赖 NTFS 同卷硬链接与 `lstat` 长度/ino 身份；exFAT/网络盘/同步盘不支持硬链接或 identity 时 fail-closed 保留原件；Windows junction 按 symlink 拒绝；bootstrap 锁目录 delete-pending EPERM/EACCES 按锁竞争重试（`atomicFileLock`）；SQLite busy/locked 按既有超时/错误码归一；真实 junction/占用/升级界面需 workwin 实机验收。
6. **桌面链路**：Renderer `platform.updateDataBaseDir` → Main `PlatformChannels.UpdateDataBaseDir`（仅主窗口 mainFrame、`isAbsolute` 校验）→ `updateDataBaseDirForWindow`（同一时间仅一个迁移；MessagePort 原生确认框）→ Host `UpdateDataBaseDir` → `migrateDesktopDataBaseDir` → `DataBaseDirUpdateResult`/errorCode；Main 与 Host 在迁移期间互斥退出/关窗/清数据/重启/更新安装。设置页优先走 `platform.updateDataBaseDir`，Web/非桌面回退 `settingService.updateDataBaseDir`；错误文案覆盖 5 个 locale。

## 验收矩阵

- 正常启动无 WAL / WAL 断头/无主库/异常头 / 崩溃留 WAL（GLOBALDB-29）/ 已知二级索引缺项修复 / 主表损坏只诊断 / 未知或唯一索引拒绝 / 维护或迁移已开始不重放。
- 数据目录迁移正常路径（含 `.telemetry` 文件、skills、SQLite 快照、receipt 清理）；目标已有文件/合法 DB 保留；目标损坏取消与确认恢复；源 symlink/junction/文件替换拒绝；提交后 receipt 遗留启动校验清理；旧 `.zcode` 复制排除 receipt/recovery；旧项目表 `0011_legacy_yazcode_project_import` 边界不回归。
- 错误码/协议：`HostDataBaseDirUpdateResult` errorCode 枚举、Main 窗口来源校验、UI 文案键 5 locale 一致。
- `packages/services/test/startupIntegrity.test.ts`、`dataDirectoryMigration.test.ts` 覆盖纯 Node 矩阵；真实桌面 E2E（`conversation-session-database-startup.test.ts` 的 GLOBALDB-29/30、`configurable-data-directory.test.ts` 的 CDD05/06/07/08/10）与 workwin 实机清单见 #105 回报。
