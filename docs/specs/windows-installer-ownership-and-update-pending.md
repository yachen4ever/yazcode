# Windows 安装器所有权清单与 autoUpdater pending 修复（#106 / 上游 #101 A+B1）

## 范围

- **A**：Windows 安装器所有权清单严格校验、普通卸载统一走清单、诊断/恢复字节保真；修复本仓 Windows 包未生成 `.zcode-install-manifest` 的缺口。
- **B1**：autoUpdater 在更新源回滚（pending 版本不再提供）时的死循环修复（ZCT-2124196508458708992），以及 renderer 对安装 IPC reject 的锁释放。
- **B2 暂缓**：不引入原生 `update-signature.cpp` / 验签 helper / 安装前 Authenticode 拒绝逻辑，不改变下载期签名校验行为（当前发布包未签名，强验签会阻断自动更新；待签名策略明确后另开单）。

## A：安装器所有权清单与卸载语义

1. **清单生成**：`electron-builder.config.js` 对所有 `actualWindowsTarget` 生成 `.zcode-install-manifest`（不再依赖 `shouldPackageWindowsCuaHelper` / Computer Use Helper）；遍历应用输出目录时跳过 manifest 自身，避免历史残留形成自引用条目。清单文件名保持 `.zcode-install-manifest` 以兼容既有 yazcode 安装；`shouldPackageWindowsCuaHelper` 仍只约束 CUA helper 分支。
2. **严格校验**：`installer.nsh` 覆盖更新与普通卸载都先完整校验清单再删除：
   - 清单为 UTF-8、每行 CRLF；经 `ReadFile` + `MultiByteToWideChar(65001)` 解码；拒绝空行、未终止、坏字节、超长、绝对路径/`..`/通配符/冒号斜杠、逐级父路径 `GetFileAttributesW` 不可访问/重解析点（junction/符号链接）/文件目录类型错配；清单必须包含主程序 `${APP_EXECUTABLE_FILENAME}`；
   - 覆盖更新缺清单保持兼容 `cleanup-skipped reason=manifest-missing action=preserve`；普通卸载缺清单或任何清单校验失败都 `cleanup-failed`、退出码 2、不删除任何文件；
   - 进入清理时保存 `--updated` 模式（避免 electron-builder `${isUpdated}` 写 `$R9` 覆盖解码缓冲）。
3. **删除范围**：覆盖更新只删清单内受管文件（不裁剪目录）；普通卸载还处理 NSIS 生成文件（`uninstallerIcon.ico`、`resources\elevate.exe`、清单、卸载器）并只对受管文件父目录/安装根做非递归移除；卸载器与清单最后删，清单先备份到 `$PLUGINSDIR`，prune 失败且清单已删时安全恢复。
4. **旧卸载器失败恢复**：快照读写改为原始字节校验（严格 CRLF/EOF/UTF-8 原样复制），自引用清单兼容只剔除自引用行，不补齐坏记录。`ZCodeStopPreviousInstallProcesses` 既有整路径进程校验机制保持不变。
5. **诊断与文案**：每项 `cleanup-file` / `cleanup-failed reason=... path=... win32-error=...`；失败 `SetErrorLevel 2` 并 Abort。保留本仓 `yazcode-installer.log`/`yazcode-uninstaller.log`/`DetailPrint "yazcode: ..."`/中文 yazcode 文案；上游新增 Abort 文案中的 `ZCode` 已改为 `yazcode`。测试夹具内 `ZCode.exe` 等夹具名保持上游原样。
6. **测试**：`test-installer-preserve-files.mjs`（普通卸载/覆盖更新、清单非法/只有 LF/未终止/坏 UTF-8、重解析点、缺失清单、UTF-8 文件名、锁定文件/卸载器重试、旧卸载器自引用恢复）、`installer-standalone-uninstall.nsi`、`installer-nsh-smoke.nsi`；需 Windows NSIS 运行环境（workwin 验收）。

## B1：autoUpdater pending 回滚死循环修复

- 恢复出的伪 ready（`readyUpdateRestoredFromPendingReleaseNotes`）点击安装时不再清掉 ready 后直接 `downloadAvailableUpdate`（本进程未 check 过，必抛 `Please check update first`，pending 无清除路径形成死循环）；改为 `recheckAfterDownload?.("restored-pending-install")` 向更新源确认一次。若 `rejectUnavailable`（renderer IPC 入口）直接抛 `Update is not ready to install: confirming pending update version=...`，确认完成前不可准入。
- `update-not-available` 时若菜单仍是恢复出的伪 ready：清 ready 状态、菜单归位 idle、`clearPersistedPostUpdateReleaseNotesForVersion(staleVersion, "remote-no-longer-offers-pending-update")`；本进程真实下载的 ready 不移除。
- renderer `UpdateStatusDialogController` 对 `quitAndInstallUpdate` reject 只释放按钮锁并 debug 日志，不关窗/不覆盖广播状态（早点击确认中 reject 后可再次点击）。
- 保留本仓 fork 行为：惰性 `getAutoUpdaterInstance()`、`applyUpdateProvider`（GitHub Releases/custom feed）、force update 空实现、`yazcode://` 深链、遥测剥离。
- 测试：`packages/desktop/scripts/auto-update-rollback-pending-smoke.mjs` 四场景（still-offered/rolled-back × settled/early-click）；本机 3 vCPU Linux 若无法运行 Electron 隔离夹具，如实记录并列入 workwin 实机。

## 验证与实机清单

- 本机可跑：`pnpm typecheck`、`pnpm lint`、`pnpm fmt:check`、架构/目标单测；`test:auto-update-rollback-pending-smoke`（若 Electron 环境可用）。
- workwin 实机：`test-installer-preserve-files` / `test:installer-nsh-smoke`；现有 yazcode 安装覆盖升级保留用户/无关文件与目录、清单生成与自引用、普通交互//S 卸载、清单缺失/损坏不删文件、junction/占用重试；自动更新源撤回 pending 场景（保留缓存、不重新下载、回滚后清除提示与 pending、early click 行为）；升级/卸载完整回归。
