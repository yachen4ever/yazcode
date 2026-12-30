# Changelog

yazcode 使用年份号段 `26.y.z`（y = 引入上游变更的批次，z = 纯内部迭代）。更早的 `1.0.x`
版本属 ZCodium 同源期（2026-10-04 ~ 10-07），历史见对应的 GitHub releases，此处不再罗列。

**号段口径勘误（2026-10-28）**：`y` 位严格指「引入上游（zai-org/ZCode、ZCodium）代码或
功能面变更的批次」，**自发功能不 bump y**。26.2.0（gen-ui 为自研先行）与 26.4.0、26.5.0
（自发功能与内部能力，按口径应属 26.3.z）不符合该定义，属历史遗留——tag 与发布产物保持
原号不追溯；自本勘误起严格回归：下一个引入上游变更的批次为 **26.6.0**，其余一律 z 位
递增（本版 26.5.1 即勘误后首个 z 位版本）。

每个版本的完整产物与说明见 [Releases](https://github.com/yachen4ever/yazcode/releases)。

## 26.7.3 验收结论

- **CI 与 Release（Windows + Linux x64，2026-12-31）**：tests run `52781696506` success、licenses-notices run `52781695884` success、Release run `52781725518` success（`linux_amd64=true`，Windows + Linux x64 AppImage，14 项产物；`keep_draft=true` 下 `publish` 按设计跳过）；tag `v26.7.3` @ `80c0fac57`。产物：Windows exe `yazcode-26.7.3-win-x64.exe` 265,421,091 B（sha256 `13dd9e4f1e56ab8164ae0a47f0b6dd3798c41656fdb46f5ca1e73e31c38cde28`）、Linux x64 AppImage `yazcode-26.7.3-linux-x86_64.AppImage` 311,059,960 B（sha256 `9b24ad6f587757c33aadacec5f8e7fc8591e863b84af10677ba38b693b702c74`）、CLI `yazcode-26.7.3.tar.gz` 91,942,784 B（sha256 `a818bd198cd8aaf920af5829089ab2251d6562c6939cb097db7902b3a587e0c7`）与四平台 remote assets。
- **minttest 双盲（Linux x86_64，2026-12-31，issue #135）PASS**：AppImage sha256 与 GitHub 资产一致；V1 启动/版本 `v26.7.3`/既有数据与重启 PASS；V2 设置「数据与统计」入口（数据同步、使用统计、项目管理、Worktrees、归档管理、分享管理）与归档管理全链路（搜索、项目筛选、取消归档、永久删除确认与计数）PASS；V3 Worktrees 设置页（设备/项目筛选、worktree 列表/计数/占用空间、删除确认与刷新）+ 项目菜单跳转预选且无旧弹窗 PASS；V4 对话/Bash 工具/会话切换 + OpenViking 0.6.0 连接与 1.0.10 hooks/召回 PASS。严重 0。一般 1 条为恢复旧数据后 pending draft 目录缺失的首击报错（既有 `prepareSession(reuseDraft)` 契约，非本版改动；记录待修）；建议 2 条记录（worktree 删除后任务仍显示 Worktree 标识、按项目视图未归类草稿不可见）。
- **workwin 一等实机验收（Windows，2026-12-31）**：部署前 0 进程 → 备份 `setting.json` / `provider_config.json` / `cli/config.json` / `tasks-index.sqlite` 为 `*.pre-2673-20261231-014028` → 安装包三端哈希一致（`13dd9e4f…de28`）→ 静默安装 exit 0 / 77.2s → `DisplayVersion=26.7.3` / `ProductVersion=26.7.3.0` / `FileVersion=26.7.3`；随包 `resources/openviking/zcode/plugin.json` 为 1.0.10，`.zcode-install-manifest` 185,911 B / 2,480 行（sha256 `0c8c76a5…`）保持；启动后 CLI config 的 hooks/MCP 仍指向包内 `resources/openviking/zcode`、`OPENVIKING_INTEGRATION_VERSION=1.0.10` ×4 与 `OPENVIKING_TRANSCRIPT_ROOT` 保持；UI 底部显示 `yazcode` / `v26.7.3`，历史任务列表可见、无登录墙；通过 CDP 实测设置「数据与统计」导航含 项目管理 / Worktrees / 归档管理 / 分享管理，归档管理页正常渲染（21 + 68 + 8 + 11 个已归档会话分组与自动归档设置）、Worktrees 页正常渲染（本机 · 用户，0 个 · 约 0 B，空态）；基线保留：`setting.json` / `provider_config.json` / `hide-ai-copilot.user.js` 哈希与升级前一致，locale=zh-CN、memoryProvider=openviking、dataBaseDir 空，任务库 5,984,256 B。
- **收尾**：无调试端口干净重启（15 进程，9229 不监听），workwin 暂存目录已清理、配置备份保留；`v26.7.3` 已转 official Latest（2026-12-30T17:45:10Z），tag 已回推内网 origin（两侧各 48 个 tag 一致）。
- **未执行/说明**：workwin 验收以 CDP DOM/导航实测为主，未做完整鼠标交互式 Worktrees/归档操作（由 minttest V2/V3 覆盖）；`tasks-index.sqlite` 运行中无法计算哈希，仅核大小；双盲发现的一般项（pending draft 目录缺失）与两条建议记录待后续版本评估处理。

## 26.7.3

- **恢复设置「数据与统计」归档/项目/分享管理入口（#131）**：修复 26.6.0 重基线冲突处理丢失 `projects` / `archives` / `shares` setting section 的问题，恢复归档管理、项目管理、分享管理入口与设置搜索可达性；已归档会话数据仍在 Host `tasks-index`，未丢失。
- **补齐设置 › Worktrees 设备级管理页（上游 v4.2.0，#132 / PR #133）**：按上游 v4.2.0 增加仅桌面端的 Worktrees 设置页（设备 Scope、按项目分组的受管 worktree 列表、占用空间、打开任务、异步删除/移除记录）；项目菜单 › Worktrees 改为跳转设置页并预选设备/项目，旧的 project-scoped `ManagedWorktreesDialog` 收敛移除。配套补齐 `IManagedWorktreeInventoryService` 设备级 inventory 通道与服务、desktop/source-settings/renderer 代理、`/api/server-info` 的 `managedWorktrees` 能力声明与 Web/手机 channel stub 拒绝；解除远端 worktree local-only 限制并补齐 CLI 远程 worktree cwd/归属/冷恢复/永久删除校验（session owner_project_path 迁移 0027）、Host 退出保护与 Source Server 运行中 worktree 任务提示，保留 `.yazcode` 数据根与既有 worktree 创建/分叉行为；5 语言文案同步。
- **发布目标**：本版启用 `linux_amd64=true`（Windows + Linux x64 AppImage，供 minttest 双盲）；Windows 仍为一等验收平台，默认 Windows-only 口径不变。

## 26.7.2

- **OpenViking 客户端集成 1.0.8 → 1.0.10（上游 f0b6cdcd / v0.6.0；#127 / PR #128）**：同步 `examples/agent-hook-plugin` 的 4 个变更文件（commit `f0b6cdcd98aa08606d2037ca0ca7e2b34e75b9fe`，2026-12-24；官方 latest bundle `20261224-f0b6cdcd98`，`v0.6.0` tag `b8340cc3` 内 vendored 文件一致）到 `vendor/openviking`：`plugin.json` / `openviking.integration.json` 升到 1.0.10；`lib/recall-core.mjs` 下线已弃用的 `/api/v1/search/recall` 端点调用与旧版降级链（上游 #9810），只保留 `/api/v1/search/search` context 路径（服务端 0.6.0 已移除 `/recall`）；`lib/doctor-core.mjs` 同步移除 `/search/recall` 降级检查。`INTEGRATION_VERSION` 与 hooks 版本对账同步 1.0.10（旧版本存量配置启动时自动重写）；`host.mjs` 等未变，保留本 fork `hosts/zcode/host.mjs` 的 `locate()` 数据根适配。为升级 OpenViking 服务端 0.6.0 做准备。

## 26.7.2 验收结论

- **CI 与 Release（Windows-only，2026-12-25）**：tests run `51783789146` success、licenses-notices run `51783789129` success、Release run `51783806676` success（默认 Windows-only；`keep_draft=true` 下 `publish` 按设计跳过）；tag `v26.7.2` @ `71b28c325`。产物共 12 项：`yazcode-26.7.2-win-x64.exe` 265,427,897 B（sha256 `201fac58c790762ba8fe9b400ece6ca347dbb9eebe22c525389ec08feeb3ebdb`）、CLI `yazcode-26.7.2.tar.gz` 91,914,685 B（sha256 `9521b7dcc013439344ce51b7ce9d039848733e506a99f0a53bede45e9641d1fb`）与四平台 remote assets。
- **workwin 一等实机验收（Windows，2026-12-25）**：GitHub `sha256.txt` = m5air 下载副本 = workwin 暂存哈希三端一致（`201fac58…ebdb`）。用户手动退出并授权清理残留（复查 0 进程）→ 备份 `setting.json` / `provider_config.json` / `cli/config.json` / `tasks-index.sqlite` 为 `*.pre-2672-20261225-210927` → 静默安装 exit 0 / 61.9s → `DisplayVersion=26.7.2` / `ProductVersion=26.7.2.0` / `FileVersion=26.7.2`。随包 `resources/openviking` 的 `plugin.json` / `openviking.integration.json` 均 1.0.10，`recall-core.mjs` 已无 `/api/v1/search/recall` 且保留 `/api/v1/search/search`。启动后 CLI config 自动对账：hooks 标记 1.0.8×4 → 1.0.10×4（无 1.0.8 残留），hooks/MCP 继续指向包内 `resources/openviking/zcode`，`OPENVIKING_TRANSCRIPT_ROOT` 保留；真实 MCP 握手（包内 1.0.10 `mcp-proxy.mjs` × 现役服务端 0.5.10）返回 18 tools（含 `session_history` / `rm` / `mv`，无 `health`）。UI 底部显示 `yazcode` / `v26.7.2`，历史任务列表可见、无登录墙；基线保留：`setting.json` / `provider_config.json` / `hide-ai-copilot.user.js` 哈希与升级前一致，`locale=zh-CN`、`memoryProvider=openviking`、`dataBaseDir` 空，任务库 5,574,656 B。
- **收尾**：无调试端口干净重启（15 进程，9229 不监听），workwin 暂存目录已清理、配置备份保留；`v26.7.2` 已转 official Latest（2026-12-25T13:13:17Z），tag 已回推内网 origin（两侧各 47 个 tag 一致）。
- **未执行/说明**：本版仅 Windows 产物，按平台口径跳过 minttest 双盲；OpenViking 服务端仍为 0.5.10，服务端 0.6.0 升级与联调不在本版验收范围（1.0.10 客户端已就绪）；`tasks-index.sqlite` 运行中无法计算哈希，仅核大小与 UI 历史列表。

## 26.7.1

- **OpenViking 客户端集成 1.0.4 → 1.0.8（上游 c188ad71；#123 / PR #124）**：同步 `examples/agent-hook-plugin` 与 `examples/memory-plugin-shared/lib` 的 9 个变更文件（commit `c188ad71c27e755c1a662213a910faf65b4bdb4e`，2026-12-21）到 `vendor/openviking`：`plugin.json` / `openviking.integration.json` 升到 1.0.8，`recall-core.mjs` 收敛 legacy peer recall（#9312）、`seal-core.mjs` 隐私提示改走 `ov privacy upsert` CLI、`uri-guard.mjs` 重写 argv/`ov` 命令识别（#9440）、`doctor-core.mjs` 识别 cmd.exe 双引号 hook 路径，`config-schema.mjs` / `ov-memory-doctor.mjs` / `registrations.mjs` 同步；`INTEGRATION_VERSION` 与 hooks 版本对账同步 1.0.8（旧版本存量配置启动时自动重写）；保留本 fork `hosts/zcode/host.mjs` 的 `locate()` 数据根适配。为升级 OpenViking 服务端 0.5.10 做准备。

## 26.7.1 验收结论

- **CI 与 Release（Windows-only，2026-12-23）**：tests run `51176819467` success、licenses-notices run `51176818911` success、Release run `51176847331` success（默认 Windows-only；`keep_draft=true` 下 `publish` 按设计跳过）；tag `v26.7.1` @ `e13120bd4`。产物含 `yazcode-26.7.1-win-x64.exe` 265,421,990 B（sha256 `3f74a95c4fa3fba300e51bb34998ba9c8fccb42ad11785420e8ac0311029e2a2`）、CLI `yazcode-26.7.1.tar.gz` 91,899,115 B（sha256 `c4a1809e5f2b9a2e51d5d181563eec535e7f2d5adeec30ef21ddf77c2587d099`）与四平台 remote assets，共 12 项。
- **workwin 一等实机验收（Windows，2026-12-23）**：GitHub `sha256.txt` = m5air 下载副本 = workwin 暂存哈希三端一致（`3f74a95c…`）。部署前 0 进程 → 备份 `setting.json` / `provider_config.json` / `cli/config.json` / `tasks-index.sqlite` 为 `*.pre-2671-20261223-060049` → 静默安装 exit 0 / 90.5s → `DisplayVersion=26.7.1` / `ProductVersion=26.7.1.0` / `FileVersion=26.7.1`；随包 `resources/openviking` 的 `plugin.json` / `openviking.integration.json` 均为 1.0.8。启动后 CLI config 自动对账：hooks 标记 `OPENVIKING_INTEGRATION_VERSION` 由 1.0.4×4 → 1.0.8×4（无 1.0.4 残留），hooks/MCP 继续指向包内 `resources/openviking/zcode`，`OPENVIKING_TRANSCRIPT_ROOT` 保留；真实 MCP 握手（包内 1.0.8 `mcp-proxy.mjs` × 现役服务端 0.5.9）返回 28 tools（含 `session_history`）。UI 底部显示 `yazcode` / `v26.7.1`，历史任务列表可见、无登录墙；基线保留：`setting.json` / `provider_config.json` / `hide-ai-copilot.user.js` 哈希与升级前一致，`locale=zh-CN`、`memoryProvider=openviking`、`dataBaseDir` 空。
- **收尾**：停止验收调试实例 → 无调试端口干净重启（15 进程，9229 不监听），workwin 暂存目录已清理、配置备份保留；`v26.7.1` 已转 official Latest（2026-12-22T22:12:07Z），tag 已回推内网 origin（两侧各 46 个 tag 一致）。
- **未执行/说明**：本版仅 Windows 产物，按平台口径跳过 minttest 双盲；OpenViking 服务端仍为 0.5.9，服务端 0.5.10 升级与联调不在本版验收范围（1.0.8 客户端已随包就绪）。

## 26.7.0

- **模型重复循环与重复工具结果异常防护（上游 v4.2.0，#104 / PR #109）**：按上游 §4.3 增加「相同工具调用返回相同结果」提醒，按 §5 增加流式重复循环检测与重发控制（`repetition-loop` 检测器、`turn-repetition-guard`、模型步骤 wiring 与可选 chat-completions 请求头 `x-zcode-anomaly-guard`）；异常标记经 contracts/runtime/adapters 传递并校验，重复循环失败不触发执行 Selection 降级，默认开启、无新增 UI 开关，保留本仓视觉桥接与 `.yazcode` 配置路径。
- **任务索引启动完整性与数据目录迁移/恢复加固（上游 v4.2.0，#105 / PR #111）**：新增启动完整性检查（已知缺失二级索引原位 `REINDEX`、主表损坏/未知索引 fail-closed）、数据目录迁移凭据校验、SQLite 快照与坏目标恢复、锁/硬链接及并发保护；保留 `.yazcode`、`ZCODE_DATA_BASE_DIR` 与旧数据根迁移适配，未带入 `unarchived_at` schema 变更；桌面设置区补齐迁移错误提示与确认流。
- **Windows 安装器所有权清单与 autoUpdater pending 回滚修复（上游 v4.2.0，#106 / PR #112）**：Windows 构建统一生成并严格校验 `.zcode-install-manifest`（跳过清单自身、覆盖更新与普通卸载/诊断/原始字节恢复），保留 `yazcode` 日志与产品名适配；`autoUpdater` 对持久化 pending 先经 manifest 确认，远端撤回时清除伪 ready/pending 回到 idle，确认期间拒绝安装并保留提示状态；新增 4 场景回滚 smoke。原生 Authenticode 验签/helper（B2）按用户决定暂缓，未随本版引入。
- **Summary 文件安全撤销加固（上游 v4.2.0，#107 / PR #113）**：移植 102-A/102-B 契约、runtime/tool settlement、checkpoint 与 Summary 版本/`discontinuous` 投影、`logEpoch`/版本缓存键与 5 locale「分段编辑」文案；强化文件撤销预检、缺口合并、删除/移动/覆盖还原、在途 IO 结算与失败隔离；保留现有协议名，排除 Goal 回退、编辑 UX、状态栏 capsule 等无关项。
- **反馈与日志导出隐私脱敏加固（上游 v4.2.0，#108 / PR #110）**：统一 `packages/shared/src/feedback-privacy`（含 `sanitizeSensitiveLogChunk`、`redactDiagnosticLogText`、计数键白名单）并接入桌面导出/反馈归档与 adapters 日志序列化；日志导出 rollout 增加 `contentPolicy: "model-io"`，修复畸形内容 fail-closed 与两处遗留 `.zcode` archivePrefix，保留 `.yazcode` 数据根与官方服务门禁。
- **发布目标**：本版启用 `linux_amd64=true`（Linux x64 / amd64 AppImage 供 minttest 双盲）；Windows 仍为一等验收平台，默认 Windows-only 口径不变。

## 26.7.0 验收结论

- **minttest 双盲（Linux x86_64，2026-12-20）PASS**：issue #117 V1–V6 验证通过、无阻断缺陷；V2-1 目标符号链接经 `canonicalPath` 解析为真实目录（源数据树 symlink 才拒绝，属任务书口径过宽）、V2-2 `setting.json` 留原处为 bootstrap 定位设计、V6-1 `project.not-found` 为切回目录后未按「重启后生效」提示重启导致新旧运行根分裂（非迁移丢项目）；两条非阻断 UX 建议已记录。`yazcode-26.7.0-linux-x86_64.AppImage` 311,026,080 B，sha256 `1f82f7ab9ca3bfca72fa8bc24e6ad0f830cb71777264138634b7fa4d434fce1c`（GitHub digest = 本地 = minttest）。
- **CI 与 Release**：Release run `50515037088`（`linux_amd64=true`，Windows + Linux x64）全 job success（`publish` 按 `keep_draft=true` 跳过）；licenses-notices run `50515014348` success；tests run `50515014261` attempt 2 success（首轮 1 例 dynamic-workflow 测试时序竞态，同代码本地 15/15 通过，重跑全绿，非本批代码回归）。tag `v26.7.0` @ `9d986b0a5`。
- **workwin 一等实机验收（Windows，2026-12-20）**：Windows exe 265,409,977 B，sha256 `3eab7035e107bbe0a36298913d1cccf0a94e84e51777b75524e012d9f376b4a9`（GitHub `sha256.txt` = 本地预下载 = workwin 暂存哈希三端一致）。用户放行并授权停进程（部署前 0 进程）→ 备份 `setting.json` / `provider_config.json` / `cli/config.json` / `tasks-index.sqlite` 为 `*.pre-2670-20261220-234452` → 静默安装 exit 0 / 37.6s → `DisplayVersion=26.7.0` / `ProductVersion=26.7.0.0` / `FileVersion=26.7.0`。
- **安装器清单（#106 A）**：安装目录生成 `.zcode-install-manifest`（185,911 B / 2,480 行，sha256 `0c8c76a5e0c9fa233c777c4d2918bb4d2f67639b960f7b33f556736e6baabb3f`），UTF-8/CRLF/尾部完整，含 `yazcode.exe` 与 `resources\glm\zcode.cjs`、不含清单自身；Windows 包生成不再依赖 CUA helper 门禁。
- **升级保留与运行回归**：`provider_config.json` 升级前后哈希一致；`setting.json` 核心字段保持（`locale=zh-CN`、`memoryProvider=openviking`、`dataBaseDir` 空）；`hide-ai-copilot.user.js` hash `0a538a70dcdd3a9ad9bc0787f5b8225c006e54adac2ec4a3925ce2bbee8391c0` 保持；CLI config `OPENVIKING_INTEGRATION_VERSION=1.0.4` ×4 与 `OPENVIKING_TRANSCRIPT_ROOT` 保持；任务库 5,414,912 B 打开正常、历史任务列表可见；UI 底部 `yazcode` / `v26.7.0`、无登录墙，设置-常规「数据存储路径」界面渲染正常。
- **真实模型与工具回合**：UI 发送「请只回复：收到」约 6s 返回「收到」；随后发送 Bash 工具任务 `echo yazcode-2670-ok` 约 10s 返回 `yazcode-2670-ok`（1 命令），验证模型请求与工具结算链路。
- **收尾**：停止验收调试实例 → 无调试端口干净重启（17 进程，9229 不监听，计划任务已注销，workwin 暂存目录已清理，配置备份保留）；`v26.7.0` 已转 official Latest（2026-12-20T15:54:03Z），tag 已回推内网 origin（两侧各 45 个 tag 一致）。
- **未执行/观察**：`test:installer-preserve-files` / `test:installer-nsh-smoke` 未在 workwin 运行（需 NSIS 工具链/夹具，且未做卸载以免移除在用安装）；自动更新源撤回 pending 实机未模拟（m5air 隔离 smoke 4/4 PASS）；数据目录迁移的破坏性 Windows 场景（硬链接/junction/占用重试）未在 workwin 变更真实数据目录。启动日志中的 legacy `bot-config.v3.json`（`provider=astrbot`）初始化失败与 BroadcastHub invalid host response 警告在 12/14、12/16 历史日志同样出现，非本版引入，未影响启动/对话/工具。
- **验收副作用**：`work_agent` 项目新增一条验收任务「请只回复：收到」（含工具调用测试），UI 无删除入口未强删。

## 26.6.3

- **OpenViking 客户端集成 1.0.1 → 1.0.4（上游 v0.5.9）**：同步 `examples/agent-hook-plugin` 与 `examples/memory-plugin-shared/lib`（commit `bcb3127477e645ac2d3198b7ece9f1f28a9520b2`）到 `vendor/openviking`：原生 Windows 支持（`lib/home.mjs` 按 `USERPROFILE` 解析用户目录、`win-path.mjs`、`atomic-write.mjs`、`hook-io.mjs`、`plugin-tags.mjs`、`cli-launch.mjs`、`flow/entry.mjs`）、OpenClaw/Hermes/Magpie 共享 flow 收敛与 install 辅助更新；`INTEGRATION_VERSION` 与 hooks 版本对账同步 1.0.4（旧版本存量配置启动时自动重写）；保留本 fork `hosts/zcode/host.mjs` 的 `locate()` 数据根适配（`OPENVIKING_TRANSCRIPT_ROOT` → `~/.yazcode` → `~/.zcode`，复用上游 `userHome()`）。

## 26.6.2

- **Windows Computer Use**：修复 26.6.0 桌面 Windows CUA 不可用——恢复 node_repl-host 的 trycua 运行时捕获接线（`ZCODE_CUA_DRIVER_SOCKET` → 连接嵌入 daemon；`ZCODE_CUA_DRIVER_EMBEDDED=1` / `ZCODE_CUA_PERMISSION_BROKER_SOCKET=in-process` → 同进程 `CuaDriver.create`，同时修复独立 CLI in-process 与 macOS 嵌入宿主回归）；桌面 Windows 注入 in-process sentinel + authority，不再创建/解析 Windows helper recipe，启动不再出现 `[stable-cua-transport] Windows CUA helper recipe unavailable`，也不再注入 `ZCODE_CUA_PERMISSION_BROKER_UNAVAILABLE`。上游 v4 `zcodeCuaRuntime` helper 路径保留为契约门后的休眠路径；打包新增 trycua 运行时资产（含 `node-runtime-NOTICE.md`）、PE 架构与许可台账/`THIRD-PARTY-NOTICES` 校验。该实现替代 26.6.0 的「Windows CUA helper 不随包」限制。
- **Computer Use 插件缓存修复**：`node-repl-host@0.7.1` 的官方插件 seed 补录嵌套运行时 `dist/mcp/node_modules`（`runtimeSubtrees` + `requiredSeedPaths` fail-closed，SEA 清单同源收集），并把 `dist/build-identity.json` 改为 `{cuaHelperBuildId, serverSha256, runtimeSha256}` 内容摘要（桌面打包替换目标平台运行时后重算）；修复 26.6.0→26.6.2 同版本升级命中旧 server.js 缓存与缓存缺 trycua 客户端导致 Windows CUA 仍不可用的问题。
- **账号体系 UI 残留清理（#87/#88/#89）**：底部身份区固定显示 `yazcode` + 版本号（`ZCODE_VERSION`），移除「连接使用」/登录/退出/OAuth 恢复/套餐/奖励等账号入口，菜单只保留语言/主题/界面模式/缩放；设置侧栏删除「Z.AI 服务」死页（导航、路由、死组件与文案移除，服务层 schema 保留）；zh-CN 补齐相对 en-US 的 139 个缺失键并新增 `i18n:check` 键完备性门禁（接入 pre-push 与 CI tests）。依赖已移除账号入口的账号/套餐/营销类 WDIO e2e 以 skip 退役，非账号的重挂载场景改用 renderer reload。

## 26.6.3 验收结论

- **workwin 一等实机验收（Windows-only，2026-12-16）**：CI tests run `49613779060` 全绿、licenses-notices run `49613778474` success、Release run `49613802328` 全绿（keep_draft 构建后人工转 official）；tag `v26.6.3` @ `94c450cfb`。安装包 `yazcode-26.6.3-win-x64.exe` 265,353,950 B，sha256 `3a192b9c53d1040e2c7fa650a459979cd92f938d5c869f47620b4fdbe83960f5`（GitHub `sha256.txt` = 本机复算 = workwin 暂存哈希三端一致）。
- **部署**：用户放行后停进程门禁 0 进程 → 备份配置 `*-pre-2663-20261216-082310` → 静默安装 38.7s（exit 0）→ `DisplayVersion=26.6.3` / `ProductVersion=26.6.3.0`；随包 `resources/openviking` 的 `openviking.integration.json` / `plugin.json` 均为 1.0.4，`lib/home.mjs`、`lib/flow/entry.mjs`、`lib/hook-io.mjs`、`lib/win-path.mjs`、`install/registrations.mjs` 在位。
- **OpenViking 1.0.4 行为验证**：应用启动后 CLI config 自动从旧 1.0.1×4 迁移为 `OPENVIKING_INTEGRATION_VERSION=1.0.4` ×4（0 处 1.0.1 残留），hooks/MCP 指向包内 `resources/openviking/zcode`，`OPENVIKING_TRANSCRIPT_ROOT` 保留；Windows 探针 `userHome()` 使用 `USERPROFILE`（true）、`host.locate()` 命中 `~/.yazcode/cli/rollout/model-io-*.jsonl`；真实 MCP 握手（initialize → tools/list）返回 28 工具；UI 底部显示 `yazcode` + `v26.6.3`、无登录墙/旧账号残留。
- **收尾**：无调试端口干净重启（15 进程、9229 不监听）；workwin 暂存安装包/脚本清理，配置备份保留；`v26.6.3` 已转 official Latest（2026-12-16T00:26:37Z），tag 已回推内网 origin。

## 26.6.2 验收结论

- **workwin 一等实机验收（Windows-only，2026-12-16）**：CI tests run `49601928347` 全绿；Release run `49601984396` 全绿（tag `v26.6.2` @ `0634b40d9`，Windows-only，keep draft 构建后人工转 official）。安装包 `yazcode-26.6.2-win-x64.exe` 265,331,453 B，sha256 `66430bdd68233b8d8af566527b3009f4dd48b94aeef6c9ceac73e542b05eaca7`，GitHub `sha256.txt` 与 workwin 本地哈希一致。
- **安装与缓存升级验证**：停进程门禁 0 进程 → 备份配置（`*-pre-2662-20261216-014745`）→ 静默安装 40.7s（exit 0）→ `DisplayVersion=26.6.2` / `ProductVersion=26.6.2.0`；随包无 `resources/tools/cua-helper`，trycua 运行时存在。启动后官方插件缓存自动从旧 marker（`{"cuaHelperBuildId":""}`）重新 seed：新 `build-identity.json` 含 `serverSha256=cc67e7d7…` / `runtimeSha256=2259792c…`，缓存 `server.js` 哈希与随包一致，缓存 `node-repl-host/0.7.1/dist/mcp/node_modules/@trycua` 含 `cua-driver` + `cua-driver-win32-x64-msvc`；启动日志无 `stable-cua-transport` / helper recipe / `PERMISSION_BROKER_UNAVAILABLE` 告警。
- **CUA 实机 PASS**：通过会话让 agent 执行「用 Computer Use 打开并关闭 Windows 记事本」：`cua.getState()` 正常返回应用清单；`cua.computer` 暴露 `list_windows`/`left_click`/`key` 等工具；用 `cmd /c start notepad.exe` 拉起（本机 IFEO 将 notepad.exe 重定向到 Notepad3，实际进程 Notepad3.exe）后，CUA `list_windows` 绑定窗口、AX 树读到 24 个元素、截图确认、点击关闭按钮退出，并清理残留实例；最终 `list_windows` 与 tasklist 均无 Notepad3/notepad。已知限制：trycua 不能自行 Launch 未运行应用（文档标注未实现），需外部拉起后绑定。
- **UI/i18n 回归抽检**：工作区直接进入（无登录墙）；底部身份区显示 `yazcode` + `v26.6.2`；界面无「连接使用」「Z.AI 服务」残留。
- **收尾**：无调试端口干净重启（15 进程，9229 不监听）；workwin 暂存目录与临时脚本清理，配置备份保留；`v26.6.2` 已转 official 并标记 Latest（2026-12-15T17:55:11Z），tag 已回推内网 origin；未发布的 `v26.6.1` draft 与 tag 已清理。

## 26.6.0

- **上游重基线**：整仓一次性重基线到 zai-org/ZCode v4.0.0（`a4b444514`），结果树 = 上游 v4.0.0 树 − 不携带部分 + 本仓 delta；以 `(main, a4b444514)` 双亲 merge 提交落地，此后上游同步为真增量 merge。
- **采用上游原生实现**：v4 虚拟项目栈（`project-storage` / `project` contract，旧 `projects` / `project_roots` 经一次性迁移并入）、gen-ui 渲染链、官方插件与办公插件清单、3.15.1 系列修复、V4 CLI 测试框架（vitest + `tests/`）。
- **继续剥离**：出站遥测（ARMS、telemetryCore、conversation telemetry、local TTFT exporter）、购买 UI、对话分享、官方账号入口；官方服务开关默认全部关闭，桌面/CLI 均不发起官方平台请求。
- **退役**：fa-IR 语言包与 RTL、AstrBot 桥接、旧多目录项目实体与会话上下文登记、visual-judge 子代理、agent-model-inherit 守卫（上游已删除对应资产）。
- **保留 / 合并本仓 delta**：OpenViking 记忆三态与内置 OV、视觉桥接、system 消息归一、多目录技能限定名（`namespace:name`）、Codex hooks 兼容、探针 10s 上限 / refresh 去重 / 探测 app 缓存、CUA modular client（0.6.3）、host-env 注入边界、用户脚本、SQLite 只增契约。
- **多目录行为变化**：普通任务不再在任务行固化创建时目录快照，目录由上游虚拟项目当前 roots 派生（需要固定时请用项目/任务显式操作）。
- **ZCODIUM\_ 过渡层**：保留一版兼容读取；新配置与文档统一 `YAZCODE_*`，下一版移除。
- **visualize 默认关闭**：跟随上游默认值，用户可在插件设置中显式启用。
- **#64**：OpenViking 安装写入配置后，hooks 快照要下次启动才生效；设置页会显示重启提示。
- **#70**：首次启用 OpenViking 先显示连接表单，档位不落盘；点击“保存并启用”成功后落档并显示重启提示。
- **Computer Use（macOS）**：desktop main 启动 cua-driver 嵌入宿主并注入 `ZCODE_CUA_DRIVER_SOCKET`；Linux/Windows 继续使用随包同进程 SDK。权限状态仍由 Helper 生命周期查询。macOS 嵌入宿主尚未实机验证。
- **发布平台口径（2026-12-14）**：默认只发布 Windows 安装包（一等平台，验收在 workwin）；macOS / Linux 安装包不再随默认版本发布，仅特定版本按需构建（`release.yml` 的 `legacy_platforms` 开关）；CLI 分发包不变。
- **退役清单补充**：`.agents/skills/electron` 跟随上游 v3.18.0 删除、不恢复；`pptx` 技能退役（由 presentations 插件覆盖）；AstrBot/fa-IR/RTL 已移除。
- **上游 v4.0.0 摘要**：虚拟项目栈、gen-ui 渲染链、MCP Apps、官方插件与办公插件更新、V4 协议/网关与大量测试/构建链调整；本仓按阶段 A 裁决保留 OV、视觉桥接、TLS/自定义头、CUA 真实现等 delta。
- **验收 7 回归修复**：恢复重基线丢失的服务商级 TLS 出口与 `api.headers` 的 `{{sessionId}}` 占位符解析；首个 CLI 快照不再把任务预留的项目归属列覆盖为 NULL（多目录冷恢复保留附加目录）。
- **Windows Computer Use**：随包使用 CLI 插件运行时；本仓保留的是 JS CUA runtime，没有上游 v4 的 `zcodeCuaRuntime` native helper 资产，桌面 Windows helper 不随包（macOS 嵌入宿主接线见上条）。
- **远端资产发布链**：对齐上游 v4 `source-server-release.json` 契约，release 上传固定名 descriptor + `zz-zcode-server-<target>.tar.gz`；旧 `manifest-<arch>.json` 组件布局退役（无生产消费方，历史 Release 只读兼容保留）。

- **测试与门禁**：CLI 包测试对齐上游 vitest；本地 node:test 只运行显式 `node:test` 文件（`scripts/run-package-node-tests.mjs`，排除 WDIO e2e 与浏览器验收 fixture）；bootstrap/adapters/core 测试入口加官方服务 setup、30s 超时与串行配置；`db:schema:check` 保留 `0004_projects` 历史迁移以满足只增契约。

## 26.6.0 验收结论

- **workwin 一等实机验收（Windows-only，2026-12-14）**：三端哈希一致（`ff0b416c…`，265,309,371 字节）→ 静默安装 39s → `DisplayVersion=26.6.0` / `ProductVersion=26.6.0.0` → 启动直接进入工作区（重基线回归 #82 已修复，不再出现欢迎屏登录墙）→ 无调试端口干净重启（15 进程、9229 不监听）。
- **功能验收**：CLI 运行时 warmup、Provider 真实回合（回复「收到」，new-api consume log 记录 `og-session-fallback` effects=1，`{{sessionId}}` 链路生效）、OpenViking 连接测试 0.5.8 正常（内置记忆层关闭、全部由 OV 承担）、SessionStart hook context 写入、OV 会话捕获 `messages.jsonl`、#64 重启提示、#70 首次启用表单、保留基线（`hide-ai-copilot` 哈希 `0a538a70…`、insecureCerts、locale、provider_config）。
- **用户脚本（产品能力）PASS**：runtime preload 注册、脚本 serving/锚定、match 域注入（top/子 frame 均有 `data-hide-ai-copilot="applied"`）；具体用户脚本的站点/动态 iframe 覆盖属用户侧配置，不计入本版验收。
- **已知限制/部分项**：多目录加第二个 root 因原生文件夹选择器无法自动化，仅验证虚拟项目 roots 模型在位（PARTIAL）；Windows CUA native helper 未随包为既定限制（启动 warn 为预期降级）。
- **CI 与发布链**：tests/全部 job 绿；#77 修复后 `remote-assets` job 绿，Release 含 `source-server-release.json` + `zz-zcode-server-{darwin-arm64,darwin-x64,linux-arm64,linux-x64}.tar.gz`；Windows 安装包与 CLI 分发包齐全，无 dmg/AppImage。
- **转 official**：`v26.6.0` 已发布为 Latest（2026-12-14T12:31:17Z），tag 指向 `5ade62d28`；tag 已回推内网 origin。

## 26.5.15 验收结论

- **minttest 双盲轮（issue #63）：V1-V4 全 PASS**。主判据「工具轨迹真的落库」以量级对照成立：服务端
  `messages.jsonl` 由 26.5.14 的纯文本 **458 字节**增长到 **6899 字节 / 4 个工具块**（`Bash` `ls -la` +
  `Read`，`tool_input`/`tool_output` 齐全）；rollout 源头 `model-io-sess_201d8dfa….jsonl` **372,767 字节**。
- **存量自愈无重装实证**：minttest 是 26.5.14 装过的环境，config 原为「1.0.1 ×4、`OPENVIKING_TRANSCRIPT_ROOT`
  0 次」——启动对账后 **0→4**，四条事件命令全部补齐 transcript 根。
- **V2 回退不误伤**：`~/.zcode`（官方客户端数据）与 `~/.yazcode` 两目录并存、文件名交集为空，`locate()`
  按存在性选择，未优先取官方目录。
- **V3 install 分支**：真实走「卸载 → 重启 → install」全链，install 后 `TRANSCRIPT_ROOT ×4` / `1.0.1 ×4` /
  `set "` **0 处**；补做重启后实效验证（新会话捕获 2938 字节 / 4 工具块）。
- **V4 回归**：POSIX 形态保持（`sh -c` exit 0、3764 字符合法 `hookSpecificOutput`）；召回未退化
  （SessionStart 3825 + UserPromptSubmit 3343 字符注入）；服务端实录 **0.5.8**（上轮 0.5.7）。
- **workwin 实机部署（26.5.14 → 26.5.15）**：三端哈希 `338af21fe65a4457720551d768707240fa3c46f95190b5850951dd0d94e2e1d0`
  （154,265,267 字节）一致；`cli/config.json` 与 `v2/setting.json` 带时间戳备份；`Start-Process /S` 静默安装
  **一次成功（exitCode=0）**，20 秒内 `exeVersion=26.5.15.0` / `regVersion=26.5.15`。
  静态断言全齐：`host.mjs`+`decode.mjs` 在位、`lib/flow` **9 个**、`lib/` 28 个、`skills` **不存在**（按决策未
  vendor）、`integration=1.0.1`、`host.mjs` 含 `OPENVIKING_TRANSCRIPT_ROOT`（2 处）与 `yazcode`（4 处）。
  **win32 形态保持**（原文核对）：`set "OPENVIKING_TRANSCRIPT_ROOT=C:/Users/YaCHEN/.yazcode/cli/rollout"` + `&&` 链。
  **存量自愈又一次实机成立**：部署前 `transcriptRoot=0`（版本对但缺 env 的真实样本）→ 启动后 **4**。
  基线保持：`locale=zh-CN`、`memoryProvider=openviking`、`hide-ai-copilot.user.js` 哈希 `0a538a70`、
  MCP args 指向包内运行时。
- **两条观察的分诊**（不当「差异不大」放过）：
  1. **术语修正 = 我方任务书措辞错误**，非产品缺陷：实际落库线格式是
     `{"type":"tool","tool_name","tool_status","tool_input","tool_output"}`（`capture-utils.mjs` 的
     `buildToolPart()`），而我在判据里抄了 `decode.mjs` 的**内部表示命名**（`tool_use`/`tool_result`）。
     按实质（工具名+输入+输出齐全）判定满足。教训：capture 判据一律写落库线格式字段名。
  2. **install 后当前实例不热加载 hooks = 既有架构性质**（非 #61 引入）：hooks 在 agent 进程创建时由
     `bootstrap/src/app/runtime-config.ts:166` 一次性快照，进程内无 reload 路径；`install()` 只写配置 +
     握手自检，不重启不通知。对**首次安装**影响真实（装完立刻开会话那一轮无召回/捕获）。已开候选 **#64**
     （26.5.16），方向 a 提示重启 / b 主动重启 agent（有打断在途 turn 风险），待用户裁定 + spec 先行。
- **S2（中止回合不捕获）在本版落地为契约留档**：Stop hooks 只在 assistant 收口后触发
  （`turn-stop.ts:201`），`TurnCancelled` 走 `pauseActiveTargetForCancellation`（`turn.ts:731`）不进 stop
  hook，故中止回合无捕获触发点，属宿主事件契约设计预期，不加兜底。

## 26.5.15

- **OV capture 工具轨迹缺失修复——rollout 路径适配 yazcode 数据根（P1，issue #61）**：
  vendored `hosts/zcode/host.mjs` 的 `locate()` 写死官方 ZCode 的
  `~/.zcode/cli/rollout/model-io-<sessionId>.jsonl`，而 yazcode 的 CLI 数据根是
  `~/.yazcode`（`paths.ts` 的 `getDataBaseDir()` / `getZCodeDataRootDir()`）——Stop
  捕获读不到 rollout，服务端只落纯文本、工具轨迹（Bash/Read/Agent 等）全部丢失
  （minttest 26.5.14 验证轮 #60 补充观察 S1）。该缺口自 0.5.36 的
  `hosts/zcode-turns.mjs` 就存在，属本 fork 的数据根适配问题，非上游缺陷。
  修复采用**装配侧注入 + vendored 最小读取**：
  - `renderHooks` 在 hook 命令前缀注入 `OPENVIKING_TRANSCRIPT_ROOT`
    （`getZCodeDataRootDir()/cli/rollout`，正斜杠归一），随平台渲染为 POSIX 内联赋值
    或 win32 `set` 链；
  - `host.mjs` 的 `locate()` 只新增「读 env → `~/.yazcode` → `~/.zcode` 回退」的候选
    解析，保留上游官方目录兼容；文件带行内 `Modified by ZCode:` 声明并登记
    `copied-components.modifiedFiles`（唯一 fork 修改），门禁按登记豁免 M、仍校验上游
    存在；
  - `configPointsAt()` 把 `OPENVIKING_TRANSCRIPT_ROOT` 纳入启动对账：缺失或仍指旧
    数据根（含 1.0.1 存量配置）→ 重写注入，无需重装；`getStatus` 同步判未对齐。
  - **S2（中止回合）契约结论：设计预期，不改**。zcode host 只映射 `stop` →
    `turnEnd`（无 session-end）；CLI 仅在完成 assistant 收口后调用 Stop hooks，
    用户取消路径（`TurnCancelled`）不触发。故中止回合没有捕获触发点；若会话继续、
    后续回合的 Stop 解码整份 rollout，会顺带补采该回合的 user 轮（无 assistant
    块），否则保持未捕获。未新增兜底捕获路径。
  - 测试：`ov-transcript-path` 3 例（yazcode 根优先 + `~/.zcode` 回退 + env 注入
    优先 + 含 toolCalls rollout → tool_use/tool_result）、services 覆盖 install 注入
    与存量配置自愈 ×4/幂等、台账登记守卫；`check-vendor` 对 v0.5.8 0 漂移（登记修改
    1 处）、licenses 重生成幂等；typecheck / lint / verify:pre-push 全绿。

## 26.5.14

- **OV vendored 同步 0.5.36 → 1.0.1（上游 v0.5.8 tag，架构重构级，issue #58）**：
  OpenViking 客户端集成从 0.5.36 跨到 **1.0.1**（上游 release tag `v0.5.8`，
  commit `f3c0d54902086a38d07e45b0aec04404026c65e4`；main HEAD 已是未发布的 1.0.2，
  按任务书不取）。1.0.1 是结构性重构而非小改：
  - 各 harness 收敛为 `hosts/<client>/` 目录（`host.mjs` + `decode.mjs` +
    `hooks.json` + `fixtures/`），`hosts/index.mjs` 改为按 client id **动态 import**，
    旧静态 dispatch 表（cursor/trae/kimicode/qoder/antigravity `*.mjs`）全部消失；
  - 共享运行时从 `examples/memory-plugin-shared/lib` 迁入插件自身 `lib/`，采集/提交/
    召回/离线队列/会话开场收敛到 `lib/flow/`；`scripts/` 与 `servers/` 改走同一插件根内
    的 `../lib/*`，不再跨目录依赖 `memory-plugin-shared`（上游该目录只剩 `install/`）；
  - vendored 树按新映射重建：`zcode/lib/`（含 `flow/`）、`zcode/hosts/zcode/`（含
    `host.mjs`/`decode.mjs`/`fixtures/`）、`zcode/hosts/index.mjs`、`scripts/`
    （`hook.mjs`/`uri-guard.mjs`/`ov-memory-doctor.mjs`）、`servers/`、`plugin.json`；
    删除旧 dispatch 运行时、`scripts/request-budget.mjs` 与
    `memory-plugin-shared/lib/*.mjs`+`MANIFEST`；`skills/` 按用户决策不 vendor；
    非 zcode host 目录、`scripts/statusline.mjs`（只服务 Claude Code 状态栏）、
    `*.d.mts`、`lib/setup-wizard.mjs` 按门禁 `isTrimmed` 白名单裁剪。
  - **运行时装配**：`INTEGRATION_VERSION` 同步为 `1.0.1`；
    `resolvePackagedRuntimeRoot()` 的运行时断言从 `zcode/scripts/hook.mjs` +
    `memory-plugin-shared/lib/MANIFEST` 改为 `zcode/scripts/hook.mjs` +
    `zcode/lib/agent-hook-runtime.mjs`。`hooks.json` / `.mcp.json` 模板形态未变，
    `__OPENVIKING_PLUGIN_ROOT__` 仍指向 `zcode/`，`renderHooks` 无需改渲染逻辑。
  - **门禁与守卫**：`isTrimmed` 按动态 import 架构重定——非 zcode host 目录可整目录
    裁剪（不再有 #49 的静态表断链）；`skills/` 加入白名单；入口闭包守卫入口改为
    `scripts/hook.mjs` / `scripts/uri-guard.mjs` / `servers/mcp-proxy.mjs` /
    `hosts/zcode/host.mjs` / `scripts/ov-memory-doctor.mjs`（动态 import 不会自动到达
    host，必须显式列入）；扫描前剥离注释，避免 JSDoc 的
    `import("../../lib/flow/host.d.mts")` 类型引用被误报为运行时断链。
  - **#53/#54 语义在新架构上保持并重验**：`hooks.json` 未变，win32 `set` 链 /
    POSIX 原式两形态单测继续通过；版本对账机制不变，`0.5.36` 存量标记在启动时重写为
    `1.0.1`（单测覆盖）。台账 `copied-components.json` 的 referenceRevision/
    importRevision 更新为 `f3c0d549…`，provenance 记录 v0.5.8 / integration 1.0.1
    与裁剪范围；`THIRD-PARTY-NOTICES.md` + `inventory.json` 重生成并幂等（重跑哈希不变）。
- **自验**：`pnpm typecheck` 0 错误；`pnpm lint` 0 errors / 95 warnings；
  `pnpm --filter @zcode/services test` 136/136；`pnpm test:scripts` 48/48；
  `node scripts/check-vendor-openviking.mjs` 比对 v0.5.8 **0 漂移**、入口闭包 41 个
  `.mjs` 0 断链；实跑 `zcode/scripts/hook.mjs session-start zcode` exit 0 并返回真实
  召回上下文（与服务端 0.5.7 兼容），`uri-guard.mjs` / `mcp-proxy.mjs` 均 exit 0、
  0 处 `ERR_MODULE_NOT_FOUND`。

### 验收结论（2026-12-08，minttest 验证轮 + workwin 实机 26.5.13 → 26.5.14）

- **minttest 验证轮（issue #60，V1-V4 全 PASS）**——重点验证「1.0.1 新架构行为面」而非仅文件存在：
  - **V1 新架构召回**：CLI config `0.5.36 ×4 → 1.0.1 ×4` 迁移完成（陈旧 extraction 路径同步重写）；
    SessionStart 983 字符 + UserPromptSubmit 3586 字符**真实注入**，并用 rollout 逐条核验「内容确实
    进了模型请求上下文」；UI 侧模型按召回 URI 读取记忆。
  - **V2 Stop 捕获**：服务端 `zc-sess_…` 落盘、user/assistant 原文可读、客户端 cursor 对齐（capturedTurnIds=2）。
  - **V3 POSIX 形态（#53 保持）**：0 处 `set "`、4 条 POSIX 原式、`sh -c` exit 0 且产出合法
    `hookSpecificOutput` JSON（additionalContext 904 字符含 14 条 URI）。
  - **V4 回归**：OV **0.5.7**（服务端已升级）、对话/任务列表、visual-judge `{"page":1,"verdict":"pass"}`。
- **minttest 补充观察 S1（转 26.5.15，#61）**：capture 只落文本、缺工具轨迹——根因 `host.mjs` 的
  rollout 路径写死 `~/.zcode/` 而 yazcode 数据根是 `~/.yazcode/`（**存量缺口**，0.5.36 同行为，
  非本版引入；上游按官方目录适配，属本 fork 该适配）。同 rollout 交给 `decode.mjs` 可直接产出
  tool_use，证明解码器无问题、是落库没落。
- **workwin 实机（26.5.13 → 26.5.14）**：三端哈希 `c94a589a…`；三文件备份（setting / provider_config /
  cli.config）；`Start-Process /S` 静默安装**一次成功**（20s，未用 schtasks——沿用 26.5.13 的教训）；
  新架构断言：`host.mjs`/`decode.mjs` 在位、`lib/flow` 9 个 `.mjs`、**skills 已裁**、integration **1.0.1**。
- **workwin 版本迁移实证**：CLI config 由 **`0.5.36 ×4` 在 12 秒内自动刷新为 `1.0.1 ×4`**（零残留）；
  **win32 形态保持**——4 事件全部 `set "…=1.0.1" && …` 链；MCP 路径指向包内。
- 保留基线：locale zh-CN、hide-ai-copilot `0A538A70…`（未变）；OV 服务 **0.5.7** health/fs_ls 200；
  日志脱敏保持（`eWFj...JhOA` len 11 / `http://***` / 无明文）。
- 门禁：typecheck 0 · lint 0 errors/95 warnings（=基线）· services 136/136 · test:scripts 48/48 ·
  check-vendor 0 漂移（对 v0.5.8）· 入口闭包 41 个 `.mjs` 0 断链 · licenses 幂等。

## 26.5.13 (2026-11-29)

- **OV hook 命令按平台分支——修 Linux/macOS 端 hooks 静默失效（issue #53）**：
  `openvikingService.renderHooks()` 曾无 `process.platform` 分支，无论什么平台都把官方
  POSIX 内联赋值模板改写成 Windows cmd 形态（`set "OPENVIKING_INTEGRATION_ID=…" && … node …`）——
  `set` 非 POSIX，Linux/macOS 主机上命令串无法执行，生成的 OV hooks 实际全部静默失效
  （minttest 26.5.12 r3 #52 发现，存量缺陷）。修复：win32 保持 `rewriteHookCommandForWindows`
  的 set 链形态（Windows 是唯一生产环境，行为不变）；linux/darwin 输出 POSIX 原式
  （`VAR='v' VAR2='v2' node hook.mjs …`，envPrefix + 模板命令原文）。`renderHooks` 增加
  可选 `platform` 参数（默认 `process.platform`）供双形态注入断言；单测覆盖 win32/linux/
  darwin 三形态 + install 生成路径 POSIX 断言（12/12 绿）；Linux 本机以 `sh -c` 实跑生成的
  POSIX 命令串（沙箱 OPENVIKING_HOME）：exit 0、零 shell 语法错误、hook 端到端完成
  session-start。spec：`docs/specs/memory-provider-selection.md`「运行时来源与启动对账」。
- **OV hooks 版本标记参与启动对账——修版本冻结在首次安装值（issue #54）**：
  `configPointsAt()` 曾只比对「插件根路径 + MCP args 路径」，不校验 hooks 命令里的
  `OPENVIKING_INTEGRATION_VERSION`——26.5.9→26.5.12 包内路径未变，对账恒判「已对齐」
  永不重写，版本标记冻结在首次安装值（workwin 26.5.12 部署验收实证：包内 0.5.36、
  hooks 仍标 0.5.31；即 #52 判据③ 的真缺陷定案）。修复：`configPointsAt` 增加版本
  校验——标记缺失（旧版生成）或同文本内值不一致（半新半旧）都判未对齐，兼容 POSIX
  与 win32 两种命令形态；不匹配 → 走既有重写路径（路径漂移重写行为不变，对齐后
  no-op 幂等保持）。`getStatus()` 的 installed 判定同步收紧为「路径+版本都对齐」
  （host 启动即跑对账自愈，用户态几乎不停留在未对齐）。可选增强（界面提示
  「hooks 版本需对账」）不做：对账已自动自愈、status 需 UI 层改动，成本/收益不匹配
  （PR 说明）。单测：版本陈旧（0.5.31）→ 重写 ×4 全部变 0.5.36、幂等字节不变、
  既有 install/对账/uninstall 无回归（services 13/13）。

### 验收结论（2026-11-29，minttest 验证轮 + workwin 实机 26.5.12 → 26.5.13）

- **minttest 验证轮（issue #57）**：V1-V3 全 PASS——**#53**：hook 命令 0 处 `set "`、POSIX 原式、
  `sh -c` 实跑 **exit 0 且产出合法 hookSpecificOutput JSON**（功能真实生效）；**#54**：0.5.31 冻结 →
  重启 **10s 自愈**（零残留）→ 再重启**字节级幂等**（sha256 相同）；回归全保持（OV 0.5.6 / 对话 /
  visual-judge `{"page":1,"verdict":"pass"}`），并附「消息记录带钩子标记」作为 hooks 在 Linux 链路
  内实际触发的正向证据。
- **workwin 实机（26.5.12 → 26.5.13）**：三端哈希 `85781f4c…`；三文件备份（setting / provider_config /
  cli.config）；**#54 自愈实机实证**——现存真实冻结样本 `OPENVIKING_INTEGRATION_VERSION=0.5.31 ×4`
  在启动后 **12 秒内自动刷成 0.5.36 ×4**（0.5.31 零残留）；**#53 win32 形态保持**——4 个事件全部
  `set "…=0.5.36" && …` 链（未退化为 POSIX）；包内 hosts `.mjs` 16 个 + `antigravity.mjs` 在位。
- **安装过程异常与处置**：首次 `/S` 卡在 `extract-started` 后进程消失 → 半装态（exe 已新版但资源目录空）；
  **回滚 26.5.12 验证完整恢复**（hosts 16/scripts 4/antigravity ✓）→ 清残留后重试 26.5.13 成功
  （exit 0、资源完整）。包自身完整（sha 与 GitHub 一致），属残留进程/文件锁的瞬时问题。
- 保留基线：setting.json `BB479614…`、hide-ai-copilot `0A538A70…`（mtime 10/28 未变）、locale zh-CN；
  OV 服务 0.5.6 health/fs_ls 200；日志脱敏保持（`eWFj...JhOA` len 11 / `http://***` / 无明文）。
- 门禁：typecheck 0 · lint 0 errors/95 warnings（=基线）· verify:pre-push 0 · services 13/13。

## 26.5.12 (2026-11-26)

- **settings 写盘日志凭据脱敏（安全类，issue #46）**：`settingService` 写盘日志曾
  `JSON.stringify(settings)` 整体序列化——`openvikingConnection.userKey`（OV 用户密钥）
  与内部服务地址以明文进入 console（minttest 26.5.11 验证轮 #45 实测），违反仓库纪律
  「不在日志、示例或提交中写入凭据、真实用户数据和内部服务地址」。新增
  `redactSettingsForLog`（`packages/services/src/setting/redactSettingsForLog.ts`）：
  凭据类键（userKey/apiKey/token/secret/password/passphrase/credential，大小写不敏感）
  按既有 `maskAccessToken` 约定打码（≤8 位全长星号，否则前 4 + `...` + 后 4，换 key
  排查仍可辨识）；地址类键（url/endpoint）只保留 `scheme://***`；非敏感字段保留调试
  价值。同型排查：`grep -rn "JSON.stringify(settings"` 全仓仅此一处；同文件读取路径
  `debugLog("read result:", JSON.stringify(...))`（仅 development 输出）属同类明文
  暴露，一并处置。新增 `settingLogRedaction.test.ts` 6 例（纯函数 + 沙箱 HOME 集成：
  捕获 console 断言输出无明文假 key 与地址、可见打码形态）。
- **OV vendor host import 断链修复（P0，issue #49）**：26.5.12 前批（#43 白名单重建）把
  `vendor/openviking/zcode/hosts/` 下 9 个非 zcode host 的 dispatch `.mjs`
  （antigravity/qoder/cursor/trae/kimicode 及其 -turns/-transcript）连同 host 目录一并
  裁掉，但 `hosts/index.mjs` 仍静态 import 它们 → 安装后 `hook.mjs` 启动即
  `ERR_MODULE_NOT_FOUND`、`openviking.install` FAIL（minttest V2 #48 实测）。修复：
  ① 从上游基线 `e13f0441` 重拷 9 个 `.mjs`（git blob sha 逐一核对，字节一致）；
  ② 裁剪口径纠正（`vendor/openviking/README.md` 与门禁 `isTrimmed` 同步）——host
  **目录**（skills/hooks.json/plugin.json）仍裁，dispatch `.mjs` 不再豁免、纳入内容
  比对；③ 门禁新增**入口闭包结构守卫**：从 `zcode/scripts/hook.mjs` /
  `servers/mcp-proxy.mjs` 传递解析相对 import，断链即 fail（内容比对不校验结构的
  盲区显式化；守卫口径为入口闭包而非全量文件——上游 `hosts/<name>/runtime-index.mjs`
  的相对 import 只在官方安装器部署形态下成立）；④ 比对基准新增 **baseline 回退**：
  release/main 版本梯子全不匹配时（上游 main 已推进至 integration 0.5.40）回退
  recorded 基线 `e13f0441` 做全量内容比对，`upstreamAhead` 前进信号保留——否则回退旧
  release 会把「基线比 release 新」的差异整批误报漂移。测试 14/14（门禁 10 + 闭包
  守卫 4）；`node vendor/openviking/zcode/scripts/hook.mjs` 实跑 exit 0、无
  ERR_MODULE_NOT_FOUND。
- **本批同时包含 26.5.11 已合入内容**：OpenViking vendored 0.5.36 同步 + vendor 漂移
  门禁适配（issue #43）与 Windows 构建 ZIP 解压修复（详见 26.5.11 节；26.5.11 号段
  空缺说明随发版 bump 补充）。

### 验收结论（2026-11-28/29，minttest 验证轮 + workwin 实机 26.5.10 → 26.5.12）

- **minttest 三轮**（#48 → #51 → #52）：第一轮发现 **P0 缺陷**（vendor host import 断链：`antigravity.mjs`
  等 9 个 dispatch `.mjs` 被白名单重建误裁 → hook 启动 `ERR_MODULE_NOT_FOUND` → install 回滚）；
  修复（#49/PR #50：9 文件重拷 + **入口闭包守卫** + 门禁 baseline 回退）后 r2 仍失败——根因是
  **修复未推 GitHub 镜像**（workflow 跑镜像，镜像 main 停在修复前 commit；leader 操作失误，已补推并
  落档教训）；r3 双断言（构建源 headSha=`c350d43e` + 镜像树 9 个 host `.mjs` 逐一核对）后 R1 达成：
  包内 9 文件齐、`node index.mjs` 无断链、install OK、CLI config 生成且版本 0.5.36×4、插件根指包内。
- **#46 日志脱敏实证（win 实机）**：`writing settings to:` 行 `userKey` = `eWFj...JhOA`（长度 11）、
  `url` = `http://***`、**无 108 位明文**；`memoryProvider`/`locale` 等非敏感字段保留。
- **workwin 实机（26.5.10 → 26.5.12）**：三端哈希 `8e93c051…`（GitHub = m5air = workwin；过程中一度
  误传 r2 的 exe，已核对替换）；setting.json / provider_config.json / **cli/config.json** 三文件双备份；
  NSIS `/S` 静默安装 26.5.12 / 26.5.12.0；**包内断言 `antigravity.mjs` 在位、hosts `.mjs` 16 个**；
  OV 服务 0.5.6 health/fs_ls 均 200（yacwork admin）。
- **新发现 P1（转 26.5.13，#54）**：CLI config 的 `OPENVIKING_INTEGRATION_VERSION` 冻结在 0.5.31
  （包内已 0.5.36）——`configPointsAt()` 只校验路径不校验版本，路径未变时对账恒 no-op。功能不受影响
  （hook.mjs 实际加载包内 0.5.36 代码），仅诊断标记陈旧 + 上游 version 分支判定风险；#52 判据③ 当时被
  误判为「设计如此」，此处正式纠正。
- **观察（转 26.5.13，#53）**：hooks 命令恒生成 Windows cmd 语法（`renderHooks()` 无 `process.platform`
  分支），Linux/macOS 上 `set` 非 POSIX → **OV hooks 静默失效**（存量缺陷，26.5.9 起；Windows 生产环境
  不受影响）。
- 门禁：typecheck 0 · lint 0 errors/95 warnings（=基线）· verify:pre-push 0 · services 134/134 ·
  check-vendor 0 漂移（含入口闭包 42 个 .mjs 0 断链）· licenses 幂等。

## 26.5.11（号段空缺，未发布）

> draft 构建（44 资产）并经 minttest 针对性验证轮（#45）后，用户决定跳过 26.5.11 发布（draft 撤销），
> 全部内容随 26.5.12 交付。以下为当版内容记录：

- **构建修复：Windows 解压改用 .NET ZipFile（`scripts/prebuilt-binary-extract.mjs`）**：GitHub
  Actions windows-latest 镜像升级 PowerShell 7.5/.NET 10 后，`Expand-Archive`（内部三参数
  `ExtractToDirectory` 重载已移除）解压失败 → win x64 构建炸（run 45454881153 实证，与本版
  代码改动无关）。Windows 分支改为 `[System.IO.Compression.ZipFile]::ExtractToDirectory`
  双参数静态方法（不依赖 PowerShell 模块版本），目标目录先清空以保持 `-Force` 覆盖语义。

- **OpenViking vendored 同步 0.5.31 → 0.5.36（issue #43）**：上游 `volcengine/OpenViking`
  main HEAD `e13f0441`（release v0.5.6 的集成版本为 0.5.35，main 已在其后 bump 到
  0.5.36，以 main HEAD 为准）。三版本锚点推进（`openviking.integration.json` /
  `plugin.json` / `INTEGRATION_VERSION`）、`copied-components.json` referenceRevision/
  importRevision → `e13f0441`、provenance 更新（v0.5.6 / 0.5.36）。同步资产：共享运行时
  4 模块更新、codebuddy/zcode host 内容更新、`zcode/hosts/zcode/skills/`（4 个官方
  skills）与 `codebuddy/skills/ov-memory-doctor/` 新增；`lib/ov-http.mjs` 与上游字节
  一致（历史加固已被上游吸收）。vendored 目录白名单化（剔除 5 个非 zcode host 与
  tests/README/DESIGN 残留，与门禁 `isTrimmed` 严格一致）。
- **vendor 漂移门禁适配（issue #43 决策 b）**：比对基准从「固定 latest release」改为
  「按本地 vendored integration 版本，在 latest release 与 main HEAD 间选一致者
  （release 优先；均不一致回退 release 并标记 upstreamAhead）」——main 先于 release
  bump 的轮次不再误报；`referenceRevision` 增加「必须位于上游 main 历史」祖先校验
  （防任意 pin）；**取消 target==baseline 的免比对快速路径**——上游停在基线的场景也
  做完整内容比对，只有 0 漂移才绿，真实漂移必报（修复原快速路径的假绿漏洞）。

## 26.5.10 (2026-11-18)

- **插件视觉验收子代理 model 硬编码修正（issue #34）**：documents / pdf / spreadsheets
  三个官方插件的 `visual-judge` 子代理 frontmatter 均硬编码
  `model: account:bigmodel-individual-coding-plan/GLM-5.3-Flash`——`account:` 前缀指向
  官方 bigmodel 账号 provider，fork 环境（内网 newapi、未连接官方账号）下该账号不存在，
  子代理启动报 `Cannot start subagent: Account connection unavailable [reason=account-connection-unavailable]`（workwin 实测）。修正为 `model: inherit`
  （继承主会话模型，`INHERIT_NAMES` 既有语义，解析代码零改动）；新增资产守卫
  `scripts/test/agent-model-inherit.test.mjs`（扫描 `apps/zcode-cli/packages/*/agents/*.md`
  的 frontmatter model 拒绝 `account:` 前缀 + visual-judge × 3 断言 `inherit`），防上游
  同步把硬编码带回。
- **Provider 自定义请求头支持会话占位符 + 保护头（issue #36）**：`api.headers` 值新增
  `{{sessionId}}` 占位符——合并进请求前替换为当前会话 ID（口径同请求归因头：
  `normalizeModelSessionIdForAttribution` strip `sess_`/`subagent_agent_` 内部前缀；
  **每会话稳定**、非每请求随机，为上游 prompt 缓存命中提供前提）。经 new-api 网关等
  自建 baseURL 时 `x-opencode-session` 由配置占位符补齐（官方 `opencode.ai` 域名仍走
  归因自动注入，行为不变；归因头覆盖 provider 同名配置的优先级不变）。未知占位符原样
  保留；`Authorization`/`Host`/`Content-Length`/`Content-Type`/`Content-Encoding`/
  `Cookie` 出现在 `api.headers` 时丢弃并经 runner logger 告警（进程级去重，与 new-api
  插件保护头名单对齐）。spec：`docs/specs/provider-custom-headers.md`。
- **OV 连接配置对账——表单密钥与 ovcli.conf 脱钩自动同步（issue #38）**：workwin 实测
  记忆设置页校验 401 假报「密钥无效」而 MCP 运行时实际健康——根因是双密钥源脱钩：
  `setting.json` 的 `openvikingConnection` 与 `OPENVIKING_HOME/ovcli.conf` 可被外部 OV
  安装器更新后不一致。启动对账（`reconcileStartup()` 首段，与 runtime 路径对账独立）
  扩展连接对账：未启用档位/ovcli 缺失/两源一致时 no-op；不一致时以 ovcli key 打一次
  数据面校验（`/api/v1/fs/ls`）——有效则以 ovcli 值同步回 settings 表单并告警（日志不含
  凭据与地址），无效则保持现状（设置页如实报错）。只读 ovcli.conf（官方安装器域，
  绝不写）；写回走既有 settingService 通道。spec：`docs/specs/memory-provider-selection.md`
  「连接配置对账」节。

## 26.5.5 (2026-11-08)

- **S1（严重）用户脚本「服务中」假成功消灭**（minttest 四轮双盲发现）：脚本缺省
  `@run-at document-start` 时 DOM 未就绪，无守卫脚本的 DOM 操作抛 TypeError 被
  `executeScript` try/catch 吞成 console.warn，而 `lastInjectedAt` 在 match 回包即写——
  UI 呈「服务中 + 最后注入」但页面无任何注入产物。**根因修正此前「Linux AppImage 特有」
  的归属判断**：win 包「正常」与 Linux「失败」是验收脚本守卫差异造成的假象（B6 脚本自带
  DOMContentLoaded 守卫、四轮验证脚本无守卫），平台与形态均非变量。修法：guest 第 4 通道
  `zcode:userscripts:report`（fire-and-forget 逐脚本回执 executed/failed）→ main
  `lastExecution` 内存表（与 lastInjectedAt 同构：last-write-wins/扫描裁剪/重启清零/
  契约解析+scriptId 合法性门）→ 设置卡失败行呈现「执行失败：<原因>」destructive 徽标。
  边界：异步错误/卸载后错误不回执（spec 登记）。
- **S2 @match 输入时即时校验**：规则纯函数单一实现迁 `@zcode/shared/userscriptRules` +
  `explainMatchPatternProblem`（端口 pattern → 裸 host 改写建议等成因化提示），编辑器
  （新建/导入/编辑共用）250ms 防抖即时诊断；保存不阻断（落盘≠批准，fail-closed 由扫描
  承接）。修复「@match 带端口 → 解析失败锁死、用户自行推断原因」。
- **N1 模板注记补强**：@include 不被解析需改写 @match（迁移指引）；document-start 时
  DOM 未就绪需等待（S1 根因进模板，防再犯）。
- **发现 1（一般）模型设置页「刷新」连通性复核**（26.5.4 五轮双盲发现，修正增补批 3a 的
  归因）：3a 的聚合本就在顶部按钮——真因是**刷新语义**（refresh 重读本地设置视图、从不
  产生网络失败，Base URL 不可达刷新依然「成功」，loading 因本地重读过快结束）。修法：
  手动刷新并发连通探测（enabled∧executable+首个可用模型门控、**10s 超时兜底黑洞**、
  timer 清理）→ 失败 toast（三语）+ 绿点 `unreachable` 新态（纯内存随下次刷新重置）。
- **发现 2 模型行开关 aria 稳定化**（3b 漏网面）：模型行开关对齐接入端点模式（aria 固定
  「{name} 启用开关」+ `aria-checked` 承载状态），两个死 key 三语移除。
- **发现 3 浏览器控制主开关禁用态分态说明**：根因为 disabled 判定含 loading（「创建首个
  脚本后自动变开启」系相关性误读）——loading/插件缺失分态文案三语，保持禁用不放开
  （防陈旧状态操作）。新 spec `docs/specs/browser-control-toggle-availability.md`。
- **门禁 autocrlf 归一化**：`.gitattributes` catch-all `* text=auto eol=lf`（选型 A，
  存量影响面实证 0——全仓仅 4 文件含 CR 且全在 `-text` 字节保护内）+ 显式二进制兜底；
  Windows autocrlf checkout 的行尾伪影不再进入 fmt:check / licensing 台账等行尾敏感
  门禁（三次实踩：r9000x 26.5.2 回执、26.5.3 验收节提交、licensing 误报）。新 spec
  `docs/specs/crlf-gate-normalization.md`。
- **宿主注入语境判定显式参数化**：`isPublishInjectionTrusted(ciContext)` 显式钉死语境
  （缺省回落 `process.env.CI`，生产调用点行为不变）——两例 CI 语境测试失败的根源修复，
  测试内不再操作环境标志。
- **接入端点开关 aria 稳定化**（3b）：aria 固定「{name} 启用开关」+ `aria-checked` 承载
  状态，修正 aria 随状态翻转的快照误判。新 spec `docs/specs/model-provider-section-a11y.md`。
- **修复内置远程资源默认源死注入**：release.yml 注入 `ZCODIUM_` 名而消费端读 `YAZCODE_`
  名——注入名对齐消费端（安装版开箱即可连接 WSL/SSH 的自有发布源生效），白名单同步。
- **仓库与发版架构**：主仓迁内网 Gitea `yaclab/yazcode`（真相源，fork+PR 模型——开发机
  read、leader write、`close #N` 自动闭环），GitHub 降级为发版镜像（发版前 push main+tag
  触发 Actions）；发版顺序 spec 同步。
- **版本号说明**：26.5.4 号段空缺——draft 构建并经 minttest 五轮双盲（S1 修复确认）后，
  用户决定跳过部署与发布，draft 撤销，全部内容随本版交付（spec 行为规则 4）。

### 验收结论（2026-11-08，minttest 六轮双盲 + workwin 实机 26.5.3 → 26.5.5）

- 六轮双盲（minttest，R2 重建后连续第三轮）：**发现 2 行开关 aria 修复通过**（全表无
  「禁用」+checked=true 自相矛盾）；**S1 执行回执回归无回归**（A/B 对照与五轮一致）；
  S2/F2 回归无回退；发现 3 机制达成（禁用态短暂初始化后自动启用）。**发现 1 部分达成
  （1/3）**：绿点→「最近连接失败」转换 ✅，失败 toast 未出现、黑洞 ≤10s 无反馈、状态点
  不回绿——反馈增强层缺陷转 26.5.6，不阻塞。testers org 团队权限首战成功（16 张截图
  自助上传）。
- workwin 实机（26.5.3 → 26.5.5，保留基线全绿：hide-ai-copilot 哈希互证、GM 存储/
  insecureCerts/locale 保留、setting.json 与备份逐字节相同）：A 基线模型配置可用；
  **发现 1 win 侧验证**——Base URL 改不可达刷新后端点状态转「最近连接失败」✅（状态点
  不回绿同 Linux 复现，26.5.6 修复项 4）；**发现 2 win 侧验证**——模型行开关 aria 稳定
  为「{name} 启用开关」✅；B1/B2 常规 ✓；测试配置恢复 ✓。
- **遗留转 26.5.6 修复批**（issue #10，已派 mintdev）：刷新失败 toast 缺失/黑洞超时
  反馈缺失/状态点回绿 + i18n key 泄露（`settings.browser.control.loadingHint`）。

### 验收结论（2026-11-19，minttest 针对性验证轮 + workwin 实机 26.5.9 → 26.5.10）

- **minttest 验证轮（issue #40，AppImage `6d5c7abf…`）**：V1-V4 全 PASS——visual-judge 子代理可启动并产出
  verdict（inherit 生效，0 次命中账号连接不可用，两轮实际运行稳定）；`{{sessionId}}` 占位符配置生效、
  同会话两次请求正常；OV 连接对账脱钩后重启 ~15s 自动恢复且 `ovcli.conf` 全程未被写；回归全绿。
- **workwin 实机**：安装包三端哈希一致（`95c483e9…`：GitHub digest = m5air = workwin Get-FileHash）；
  setting.json / provider_config.json 双备份；NSIS `/S` 静默安装 DisplayVersion 26.5.10 /
  ProductVersion 26.5.10.0。
- **端到端三项全部实证**：①配 `api.headers: {"x-opencode-session": "{{sessionId}}"}` 后发起
  og-ds41f 请求——**new-api consume log 记录 `"overridden": ["x-opencode-session"]`**（渠道占位符
  被客户端头覆盖 = 会话真值已到网关；伴随 429→`billing_source: wallet` 系 Go 订阅 5h 窗口额度超限的
  上游计费回落，与本验收无关）；②visual-judge 子代理实机启动运行并完成验收回合（0 次命中账号连接
  不可用）；③OV 对账复测——注入无效 key 后启动 **8s 内自动恢复**（两源 EQUAL）+ 数据面 fs_ls=200。
- **保留基线**：hide-ai-copilot v1.1.0 哈希互证（`0A538A70…`，mtime 10/28 未变）；locale zh-CN；
  setting.json 与部署前差异仅两处且均可解释（`verifiedAt` 移除 = #38 对账预期语义「同步写回不携带旧
  校验时间戳」；`lastActiveTabIndex` 为应用运行时状态）；provider_config.json 为有意配置变更（新增
  `api.headers` 占位符，正式生效保留）。
- **门禁**：typecheck 0 · lint 0 errors/95 warnings（=基线）· verify:pre-push 0 · services 128/128 ·
  adapters 45/45（leader 本地抽查 #37 新测试 12/12）· architecture 0 violations · check-vendor 0 漂移。

## 26.5.9 (2026-11-10)

- **OV 运行时改为直接使用包内 vendored 插件**（kanzo #116）：`install()` 原先把 vendored
  运行时**复制释放**到 `~/.openviking/agent-integrations/`（官方安装器共享目录），hooks/MCP
  指向该副本——三个缺陷：①仅 install 时释放，升级后运行时版本停滞（实测包内 0.5.29、workwin
  运行时停在 0.5.23）；②官方安装器重跑可覆盖 vendored 适配；③`uninstall()` 会 `rm -rf`
  共享目录，误删官方环境。改法：hooks 命令与 MCP server 直接指向包内绝对路径（零复制）；
  **启动幂等对账**（host 启动时）——已启用但插件根 ≠ 当前包路径即重写为包内路径，覆盖
  升级/换安装目录、被官方安装器改写与旧复制释放模式的存量配置；`uninstall()` 只清 CLI 配置
  段，不写不删 `agent-integrations`；`getStatus()` = 包内运行时存在**且**配置指向当前包路径，
  version 读包内 integration.json。fail-closed：包内运行时缺失时 install 显式报错、启动对账
  不动既有配置（宁可保留旧配置也不指向坏路径）。spec `memory-provider-selection.md` 增
  「运行时来源与启动对账」节与 4 条验收场景。
- **vendored OpenViking 同步 0.5.29 → 0.5.31**（上游 v0.5.4 `9dfa9017`，PR #33）：zcode 与
  codebuddy host 的集成清单/插件清单版本锚点 0.5.31、config-schema（captureWithoutSession /
  nativeAgents / magpie harness）、uri-guard（`read(uri=)` 指引示例）、新增
  install/owned-skill；`ov-http.mjs` 与上游字节一致（v26.0.7 的 yazcode 本地 hardening 已被
  上游吸收，provenance「同步不得覆盖」口径随之修正）。`check-vendor-openviking` 0 漂移。
- **版本号说明**：26.5.9 只承载运行时来源改造与其前置 vendor 同步，无其他候选并入。

### 验收结论（2026-11-10，workwin 实机 26.5.8 → 26.5.9）

- 安装包**三端哈希一致**（`2d6b5760…`：GitHub 现挂 digest = m5air 下载副本 = workwin
  Get-FileHash）；进程清零（12 实例，优雅关闭无效后终止，未硬杀在用实例）；setting.json
  双备份（`40D2F467…` 三哈希一致）；NSIS `/S` 静默安装 DisplayVersion 26.5.9 /
  ProductVersion 26.5.9.0。
- **启动幂等对账实证（本版核心）**：安装后启动，CLI 配置 `~/.yazcode/cli/config.json` 的
  openviking 段从旧复制释放形态（`~/.openviking/agent-integrations/zcode`，
  `OPENVIKING_INTEGRATION_VERSION=0.5.23`）**自动重写为包内路径**
  （`Programs\yazcode\resources\openviking\zcode`，版本 0.5.31），hooks 与 MCP 同步切换，
  `contains_agent_integrations=False`——迁移零手动步骤。
- **运行时实证**：包内 `mcp-proxy.mjs` 以 `ELECTRON_RUN_AS_NODE` 拉起并完成
  initialize → tools/list 握手，**24 个工具**（与服务端 0.5.3 口径一致）。
- 保留基线全绿：setting.json 与备份逐字节相同；hide-ai-copilot v1.1.0 哈希互证
  （`0A538A70…`，mtime 10/28 未变）；无调试端口启动（9229 未监听）。
- 门禁：typecheck 0 · lint 0 errors/95 warnings（=基线）· services 113/113（含新增 6 例
  零复制/对账幂等/uninstall 保留/fail-closed 矩阵）· architecture 0 violations ·
  `check-vendor-openviking` 0 漂移 · licenses 幂等。

## 26.5.8 (2026-11-09)

- **重试预算档位守卫 undefined 加固**（issue #22 ①）：`isSingleAttemptBudget` /
  `isUnboundedRetryBudget` 原直接 `=== ModelRetryBudget.X`——陈旧 dist 或半新半旧依赖图下
  枚举键解析为 undefined 时，**缺省预算会被误判**（Single → 静默变单次尝试；Unbounded →
  静默放开重试），语义反转且无声。两处均加 undefined 前置排除，缺省恒 fail-open 到 default 侧；
  新增「枚举键缺失」场景回归断言。
- **门禁格式归一**（issue #22 ②）：`.gitattributes` catch-all 已在 26.5.4 落地（行尾伪影），
  本批完成**内容级排版**归一——173 个存量文件的 oxfmt 漂移归零（vendor/ov-http 零触及；
  语义恒等经 typecheck 编译期覆盖 + surface 17/17 执行级 + diff 抽查三路核验）。
- **连通性探针前缀段优化**（issue #24 ①）：一次探测跨两跳 registry refresh（S2 同步 + S4
  刷新）且无活跃会话时 app 冷启即拆——改刷新两跳去重（宿主 pushed 贯通 + CLI 侧 in-flight
  去重）与**会话内 app 复用**（TTL 60s、探测期间 checked-out 保护、身份核对防误删）。
  语义未弱化：仍真发请求、fail-closed 三方判定与 10s Single 档不变、未推送路径照旧刷新
  （personal config watcher 漏事件防线保留）。新 spec
  `docs/specs/probe-registry-refresh-dedup.md`。
- **dev 启动不再被 updater 版本校验打断**（issue #24 ②，#10 遗留 4）：electron-updater 的
  `autoUpdater` 是**惰性 getter**，模块顶层解构即当场构造实例并校验 `app.getVersion()` 的
  semver——dev（未打包）下桌面包无 version 字段 → `0.0` → 启动期 Uncaught Exception 穿透
  bundle 打断主进程初始化（**dev:desktop 自开源首提交起即不可用**，非 26.5.x 回归）。改惰性
  构造器（首次真实使用才构造），恢复 `enabled`/`canUseAutoUpdaterInCurrentRuntime` 门禁的
  设计意图；**生产路径零改动，未用假版本兜底**。
- **探针去重自证修正**（issue #29）：26.5.8 的去重假设「推送侧 `refresh("host-account-config")` 已覆盖
  探测所需数据」在 **Base URL（personal config 侧）** 不成立——推送路径的 refresh 可能发生在
  personal 文件落盘**之前**（保存/刷新竞态），跳过探测侧刷新会读到旧 Base URL。改为**双条件
  才跳过**：宿主确已推送 account config **且** 刷新新鲜度自证「最近一次 refresh 完成后 config
  源（builtin+personal）未再变化」（config 源变化即 epoch+1、refresh 完成打快照，相等才新鲜；
  从未刷新时 epoch=-1 永不新鲜 → 必刷新，fail-open 落在「多刷新一次」安全侧）。spec
  `probe-registry-refresh-dedup.md` 按修正语义重写；推送路径刷新次数 2→1，去重收益保留。

### 验收结论（2026-11-10，minttest 九轮双盲 + workwin 实机 26.5.7 → 26.5.8）

> 出包时（`70198df21`）本节按 26.5.7 记录预写占位；八轮双盲发现退化、#30 修复后重建，
> 实际验收如下随部署完成回填。

- **minttest 九轮双盲（11-10，#31 已闭合）**：八轮报「保存后不再自动探测」退化，经 #30
  自证式修复（freshness 双条件跳过 + 初始 -1 fail-open）重建后，九轮竞态主测 **5/5 全过**
  ——「blur+save 与点刷新并发」每次都出现失败 toast + 橙点、探测判定全部反映**新** Base URL
  （时延 684–1589ms），无一例读到旧 URL 的缺陷表现；竞态对照 3/3 亚秒级（362–439ms）；
  回归抽查全保持（纯刷新 toast 452ms / 黑洞 ≤10s / 正常静默 + 回绿 2309ms / S1 A/B /
  F2 三段 / S2 端口提示 / 行开关 aria / 分态文案三语）。
- **workwin 实机（26.5.7 → 26.5.8）**：安装包**三端哈希核对一致**（`b65f0019…`：GitHub
  现挂 digest = 本地副本 = 远端 Get-FileHash）；进程清零（19 个无窗口残留实例，优雅关闭
  无效后终止，未硬杀在用实例）；setting.json / provider_config.json 双备份；NSIS `/S`
  静默安装 DisplayVersion 26.5.8 / ProductVersion 26.5.8.0。
- **保留基线全绿**：setting.json 与备份逐字节相同（`40D2F467…`）；hide-ai-copilot
  v1.1.0 服务中 + mtime 证据（10/28，未被安装器触碰）；insecureCerts / locale 保留。
- **A3 竞态主场景 win 侧实证**：真实鼠标序列（focus → 输入拒连 URL → 点刷新）**2.6s**
  出现失败 toast「部分接入端点连接失败，请检查端点配置与网络」、**3.0s** 状态点转「最近
  连接失败」且精确落在被改端点（失败集仅 {ahdxit}）——判定基于新 URL，竞态修复跨平台
  成立。恢复原 URL 落盘正确（mtime/值核对）；恢复后探测报失败系 workwin 当时公网 HTTPS
  链路故障（curl 96s 超时）的如实网络事实，非回绿缺陷。
- **门禁**：typecheck 0 错误 · lint 0 errors/95 warnings（=基线）· desktop 154 · ui 125 ·
  `oxfmt --check .` 归零（3066 文件）· licenses 重生成幂等 diff 0。
- **纯刷新路径失败 toast（#22 ③）**：定性为观测窗口边缘（toast ≈5.8s 出现、可见 3s，既有
  观测窗 5.6s 恰在出现前 0.2s 结束）；去重抑制经代码级排除（去重为显式 opt-in，三处相关
  toast 均未传 dedupeKey）；九轮已按 ≥15s 窗口复测覆盖（纯刷新 toast 452ms，判为保持）。

## 26.5.7 (2026-11-08)

- **全局 toast 反馈零 rAF 依赖**（26.5.6 批，issue #10）：`components/ui/toast.tsx`（全仓约 69 处消费）
  在**投递**（容器未挂载时 rAF 循环重试）与**可见性**（rAF 翻 visible）两处依赖
  `requestAnimationFrame`——被遮挡/后台的 Electron 窗口 rAF 停摆（实测约 0.2 帧/秒甚至
  暂停）致 toast 延迟数秒或永久丢失；而同一链路走 React Scheduler（MessageChannel）的
  状态渲染不受影响——这正是「状态点转失败正常、toast 全程不见」的断点，也解释了
  26.5.4/26.5.5 两轮「刷新失败 toast 不可见」的同一根因。修法：投递改
  `toastDelivery.ts` 控制器（未挂载→缓冲、挂载同步排空，预挂载 update/dismiss 语义
  保持）+ 可见性改 CSS keyframes（motion-safe），并加**源级零 rAF 断言**防回归。
  新 spec `docs/specs/toast-visibility-throttling.md`。
- **分态文案 i18n key 三语补齐**（26.5.6 批）：26.5.5 上线浏览器控制开关分态说明时漏提交
  locale 定义（`settings.browser.control.loadingHint` / `unavailableHint` 三语全缺 →
  IntlProvider 缺 key 回退渲染 id 本身，任何 locale 下用户都看到 key）——三语补齐，并清扫
  同类遗漏（`detectModels` / `detectModelsEmpty` 的 fa 缺定义）。
- **连通性探针重试预算 Single 档 + 探测专属 10s 上限**（issue #12）：连接拒绝被
  `isNetworkFailure` 归 retryable，runner 重试环按默认预算（11 次尝试、2s→60s 指数
  退避）把毫秒级失败拖满 40s+（**10s 只是 UI race 观感，60s abort 才是真实上限**）。
  修法：`ModelRetryBudget.Single`（总尝试数 1，真发请求不变、fail-closed 不变）+
  探测专属 10s abort + 修「调用级预算被 taskType 缺省压掉」的隐藏前提。实测：连接拒绝
  > 40s → **15ms**，黑洞 5.0s。
- **SSH 主机密钥 TOFU 校验**（issue #16，移植 axiom-desu/ZCodium@1575a769，Apache-2.0）：
  本仓 `buildSSHConnectConfig` 原无 `hostVerifier`/`hostKeys`/`known_hosts`——ssh2 默认接受
  任意主机密钥，MITM 可冒充目标主机骗取密码/私钥（远端 Agent 部署链路会执行任意命令，
  风险更高）。修法：TOFU 存储与校验（`packages/server/src/remote/sshKnownHosts.ts`）+
  唯一生产建连路径注入 verifier；fail-closed 三方判定（首连落库/匹配放行/变更拒绝不覆盖，
  读取失败·schema 不兼容·首连写入失败一律拒绝）；known_hosts 只存 sha256 指纹+时间戳，
  凭据不入盘不入日志；损坏→拒绝并提示清理路径，不静默重建；**无逃生开关**；拒绝原因
  可区分（密钥变更=安全事件 / 存储故障=环境故障）。新 spec
  `docs/specs/ssh-remote-hardening.md`。
- **版本号说明**：26.5.4 与 26.5.6 号段空缺——26.5.4 draft 经 minttest 五轮双盲后用户
  决定跳过发布（draft 撤销），26.5.6 为其修复批（未单独出包）；两段内容均随本版交付
  （spec 行为规则 4）。

### 验收结论（2026-11-08，minttest 七轮双盲 + workwin 实机 26.5.5 → 26.5.7）

- **七轮双盲（minttest）：全部验收项通过，严重级/一般级均无**。发现 1 修复实效三项全达成
  ——失败 toast 真出现（zh ~1.1s / en ~1.5s / fa ~0.5-0.8s 三语实证）、黑洞形态 ~5.8s ≤10s
  有反馈、端点状态点转「最近连接失败」，正常 URL 对照静默成功；状态点 ~3.0s 回绿并保持 30s；
  i18n 原始 key 已消失（zh 实锤可读文案 + en/fa 全页无 key）；探针三档时延达标
  （拒连 ~1.1s / 黑洞 ~5.8s / 正常静默 + 回绿 ~3.0s）；回归抽查全部保持（发现 2 aria、
  S1 执行回执 A-B、S2 即时提示、F2 正负向）。15 张截图自助上传（testers 权限）。
- **workwin 实机（26.5.5 → 26.5.7）**：安装包三端哈希核对一致（`9c4b5b1a…`）；保留基线全绿
  （hide-ai-copilot 哈希互证、GM 存储/insecureCerts/locale 保留、setting.json 与备份逐字节
  相同）；A 基线模型配置可用；**发现 1 win 侧验证**——Base URL 改不可达后刷新出现失败 toast
  「部分接入端点连接失败，请检查端点配置与网络」+ 状态点「最近连接失败」，恢复 URL 后
  ~3s 回绿且无失败态；B1 列表 / B2 新建→待批准→批准→服务中 / **B6 注入实效 DOM 标记实证
  `win-ok`**（lastInjectedAt 写读链正常）；模板注记已含 DOM 未就绪与 @include 改写指引；
  测试脚本清理完毕。
- **建议级 1 条（转 26.5.8 候选）**：失败 toast 与「URL 变更保存」路径强相关——URL 不变直接
  再点刷新，一次 40×120ms 轮询（≈5-6s 窗口）未再见 toast、仅状态点保持橙。判读两假说：
  观测窗口边缘漏抓（黑洞反馈本身 ~5.8s 才现）或 toast 去重被抑制。需宽窗（≥15s）单独复测
  「纯刷新路径」定性。

## 26.5.3 (2026-11-06)

- **mint 二轮双盲修复批（F1–F7）**：
  - **F1（严重）**：Linux AppImage 内置 release 读取失败致模型配置/浏览器控制全不可用——真因是
    electron-builder 配置链为全仓唯一未清洗宿主注入的 builtin 配置消费方（宿主会话注入
    `ZCODE/YAZCODE_BUILTIN_PROVIDER_CONFIG_FILE` 把 extraResources 指向宿主 runtime 副本，打出
    「宿主 schema 内容 + 仓库旧解析器」的坏包）。修法：构建前剔除 `ZCODE_BUILTIN_PROVIDER` /
    `YAZCODE_BUILTIN_PROVIDER` 前缀注入变量 + 构建期 decode 校验 + bundle 产物存在性/JSON 断言
    （坏包打包即失败）；新 spec `docs/specs/builtin-provider-config-packaging.md`。
  - **F2**：fake-ip 代理环境（系统 DNS 把公网域名解析到 198.18.0.0/15）下「从 URL 安装」误拒
    真公网域名——该段从硬拒黑名单拆出独立 `proxyTunnelFakeIpAddresses`（TUN 虚拟映射，钉扎连接
    由代理按域名转发；非 fake-ip 环境连接该段超时 fail-closed），黑名单 some 语义与回环/私网/
    链路本地/CGNAT/TEST-NET 硬拒完整保留，SSRF 防线不削弱。
  - **F3**：目录直放 `.user.js` 拨一次启用开关即直达「服务中」、与 UI 入口批准门槛不一致——扫描
    发现的无条目新文件初始态改「待批准」（显式禁用不复活、在役脚本不降级、agent 待批准条目不受
    影响，注入面不变）。
  - **F7**：模型配置加载失败错误条加手动关闭按钮（重试重置关闭态），不再长期驻留遮挡「清除缓存」。
  - F4/F5/F6 核实处置：删除双确认现状即 spec 口径（有 GM 存储才第二道确认）；引导系统为审计版
    已移除模块不重开；模型设置重试静态三态已有、关窗现象随本版复测——处置记录
    `docs/reports/mint-2652-f4-f7-disposition.md`。
- **上游引入实施批**（ZCodium v1.17.1→v1.17.4 + zai-org 3.17.x 调研落地，
  `docs/upstream-port-tasks-20261105.md`）：
  - desktop mac 构建迁移退役 runner `macos-14` → `macos-15`（actions/runner-images#13518，
    退役日 2026-11-02 已过），另加发布矩阵合同测试（30 行锁 runner↔架构映射）；
  - 模型发现凭据脱敏（上游 ac9dbd7e 移植增强）：错误消息出 Host 前对 apiKey、生成/显式请求头值
    （含 Bearer|Basic 剥离变体）、URL userinfo/query/fragment 按原文、JSON 转义、URL 编码三形态
    长度降序替换 `[REDACTED]`；404 排查 hint 保留 origin+pathname；
  - Windows 关闭到托盘加托盘就绪门禁（`desktopTrayGate`）：Tray 创建失败时窗口不再 hide 到
    不存在的托盘，新 spec `packages/desktop/specs/desktop-tray-close-gate.md`；
  - sqlite schema 门禁基线解析改目标分支 merge-base（上游 #90 加固回流），堵「破坏性迁移 +
    baseline 同提交」的 HEAD 绕过面，无法解析时显式告警；
  - 删除断言过期（generic provider + ZCodium feed）且无引用的孤儿测试 `github-updates.test.mjs`。
- **工程**：发版顺序 spec 固化 mint 双盲环节——构建 draft → 双盲测试 → 实机部署验收 → 转正
  （`docs/specs/release-acceptance-order.md`，26.5.2 轮实际顺序回填）。

### 验收结论（2026-11-07，mint 四轮双盲 + workwin 实机 26.5.2 → 26.5.3）

- 四轮双盲（minttest，R2 重建版 AppImage）：**F1 修复确认**——原炸场景（zcode 宿主会话内启动）
  模型页完整渲染、浏览器控制默认开、`access.mode` 枚举报错归零；会话真实跑通、内置浏览器可用；
  **F2 负向矩阵四项全部闸门层拒绝**（域名伪装内网两项恢复拒绝，DoH 复核生效）；F2 正面防回退 ✓；
  F6 原症状不复现；F3/状态机/删除防回归 ✓。
- workwin 实机（26.5.2 → 26.5.3，保留基线全绿：hide-ai-copilot 哈希互证、GM 存储/
  insecureCerts/locale 保留、setting.json 与备份逐字节相同）：A 基线模型配置可用；B 验收
  新建→待批准→批准→服务中、**B6 注入实效 DOM 标记实证**（`win-ok`）+ lastInjectedAt 写读链 ✓；
  测试脚本清理 ✓。
- **S1 裁决（四轮新发现）**：Linux AppImage 用户脚本「服务中」但页面无注入产物（假成功）——
  workwin win 包注入实测正常，**归属 = Linux AppImage 特有**（Linux 侧注入实效自 26.5.0 起从未
  被验证，历轮均被 F1 阻断），转 26.5.4 修复批；26.5.3 Windows 主环境功能完整，照常转正。
- 遗留转 26.5.4：S1（Linux AppImage 注入链）、S2（@match 带端口锁死缺即时校验）、N1（@include
  无安装路径）、UX 池（模型双开关/刷新反馈/解析失败引导）。

## 26.5.2 (2026-10-30)

- **S1 修复（阻断级）：ZCode 宿主机上 yazcode 首装启动失败**（mint 双盲测试发现，
  `docs/specs/zcodium-data-root.md` 行为规则 3）：`migrateLegacyZCodeDataRoot` 整目录
  复制宿主 `.zcode` 时把携带上游迁移账本的 `tasks-index.sqlite` 一并带入——本仓迁移
  runner 采纳外来账本（宿主 `0004_project_execution_scopes` 与本仓 `0004_projects`
  同号不同物），建表撞表致启动阻断。修复：复制排除全部 `*.sqlite` / `-wal` / `-shm`
  （全树递归），yazcode 在此类机器以全新任务库起步，宿主数据原样留档；受影响机器
  补救 = 删 `~/.yazcode` 与 `.migrated-to-yazcode` 标记后重装。
- **vendored OpenViking 同步 0.5.23 → 0.5.29**（上游 v0.5.3，26 文件逐字节跟随）：
  agent-hook-plugin host/hook 文件 + lib 4 文件 + codebuddy host 系列新增；版本锚点
  推进（`INTEGRATION_VERSION = 0.5.29`）；`ov-http.mjs` 本地加固版保持不动（上游第三次
  未动）；`check-vendor-openviking.mjs` 门禁转绿。
- 附：`third-party` 许可台账随 vendored 输入重生成入库。

### 验收结论（2026-11-05，workwin 实机 26.5.1 → 26.5.2）

- 部署与保留：计划任务静默安装至 26.5.2；升级保留全绿（hide-ai-copilot manifest 哈希
  与磁盘文件互证、GM 存储/忽略证书/locale 保留、setting.json 与升级前备份逐字节相同）。
- A 基线：模型配置与活会话端到端可用；OV vendored 0.5.29 ↔ 服务端 0.5.3 MCP 连通并经
  会话实测（服务端暴露 24 工具：rule_search 属 Rules(Beta) 默认未启用，服务端配置侧
  事项）；桌面 surface 技能选择器可用，`$visualize` 在位。
- B IAB P4：列表卡（徽标/@match 域名/开关/注入状态）✓；新建→待批准（写盘不写
  enabled）→批准（enabled+sha 钉住）→服务中 ✓；编辑→哈希失配停服（enabled 仍 true
  但不服务，spec 语义）→重新批准→sha 重钉（文件↔manifest 互证），全链无 enabled:true
  写入 ✓；删除清理文件与 manifest（.bak 保留为既有惯例）✓；注入实效（guest 页 DOM
  标记实证）+ lastInjectedAt 首写与二次导航覆盖 ✓。mint 报告 F3（目录直放扫描入口
  单开关直达服务中）实机复现属实，修复归 26.5.3 批次。
- C 多目录：侧栏项目名标注 + roots 数量徽标 ✓；G1 盖章 tasks-index 任务行三件套落库
  （project_id/root_path/execution_directories，与 spec additionalDirectories 语义
  一致）✓；双 root 项目数据穿越升级无损；项目编辑器对话框渲染正确（原生目录选择器
  存在 OS 级自动化边界，创建流以既有项目数据等效覆盖）。
- 环境备注：门户 nlkf-eda.anhuitelecom.com 宿主机不可达（TCP 443 超时），hide-ai-copilot
  注入实效未复测（其服务态与注入管线经新脚本实测全通）。

## 26.5.1 (2026-10-30)

- **修复（S1 阻断级）**：ZCode 宿主机上 yazcode 首装启动失败——legacy 数据根迁移
  （`~/.zcode` → `~/.yazcode`）整目录复制把宿主 `v2/tasks-index.sqlite`（含上游迁移
  账本，其 `0004_project_execution_scopes` 与本仓 `0004_projects` 同号不同物）一并
  带入；迁移 runner 采纳外来账本（0001-0003 同源校验和被跳过）后执行本仓
  `0004_projects`，CREATE TABLE 撞上宿主已建的 projects 表阻断启动（mint 双盲测试
  实证）。现迁移复制**排除全部 `*.sqlite` / `*.sqlite-wal` / `*.sqlite-shm`**
  （全树递归，`docs/specs/zcodium-data-root.md` 行为规则 3 排除项）：yazcode 在此类
  机器以全新任务库起步；宿主 `~/.zcode` 原样保留，任务历史不迁移（上游 schema 与本仓
  不兼容，本就无法安全采纳）。受影响机器补救：删除 `~/.yazcode`（内含被污染的复制
  产物；宿主真数据在 `~/.zcode` 不动）后升级重启即可。

## 26.5.1 (2026-10-30)

- **IAB 用户脚本 P4：自助管理**（`docs/specs/iab-userscripts.md` P4 节，设置卡内展开）：
  新建（带 `==UserScript==` 模板与 @match 合法格式注记——主机名不带端口）/ 导入
  .user.js（重名询问覆盖或另存）/ 从 URL 安装（三段确认：拉取 → 元数据+源码预览 →
  点安装才落盘；https-only、20MB 上限、SSRF 防护含 DNS 钉扎与逐跳重定向重验）；
  行展开编辑器（Textarea 兜底）+ 保存/删除（双确认，GM 存储一并清理需二次确认）；
  `isValidUserScriptId` 路径段校验收紧（`.` 开头拒载，fail-closed）。**确认流红线不变**：
  写盘/导入/URL 安装动作本身永不写 manifest 的 enabled——内容变更一律落
  pending/hash_mismatch，用户批准仍是唯一放行路径（编辑 `enabled_pending_anchor` 态
  例外转 pendingApproval，防未锚定内容被直接锚定服务）。
- **修复**：GM 存储锁表跨通道共享（P4 删除通道与 guest GM 写入共用同一 per-scriptId
  锁表，消除跨实例并发绕过互斥的隐患）；desktopSaveFile 的 SSRF 守卫提取为可复用模块
  `remoteFetchGuard.ts`（行为逐项保持）。

### 验收结论（2026-10-31，workwin 实机验收，通过）

- **发布判定**：A 全 PASS + B 核心 PASS + C 无 FAIL（C3 PARTIAL）→ v26.5.1 发布；
  draft 构建 run `41089620055` 全 job 绿。B3 段 3（安装落盘→pending）实机无正向端点
  （workwin 零信任劫持全部公网地址、SSRF 正确拒绝内网端点），经同一写盘通道三处实测
  与 CI 单测背书判 PASS（用户裁定）。
- **三端哈希链**：CI `sha256.txt` = 源端（m5air）= workwin 目标端，`yazcode-26.5.1-win-x64.exe`
  = `493dd24df7adc0532561768d5e022ec2077b230af332786f47a2b77966d47304`（154,250,829 字节）；
  静默升级后 DisplayVersion 26.5.1。
- **升级保留 PASS**：26.5.0 → 26.5.1 原地升级后 manifest 原样保留（`hide-ai-copilot`
  v1.1.0 serving 态 `{enabled:true, sha256:0a538a70…}` 逐字节一致）、脚本文件、GM 存储
  与 OV hooks 0.5.23 全部保留。
- **A 基线回归（全 PASS）**：OV 接入插件 0.5.23 + MCP 24 工具握手（health「OpenViking
  is healthy (storage: VikingFS)」）；桌面 surface 60 技能条目含 visualize，CLI 直跑
  60 技能无 visualize 且可视化目录行注入自省「No」；gen-ui 六类安全边界实机复现——
  正例渲染（h1/mark/溢出列表），`..` 穿越、根外绝对路径、非 html、大写文件名均错误页
  零泄漏（根外为「未通过安全校验，已拒绝读取」变体），非法 host →「Invalid Gen UI
  URL.」；附注 guest 分区无 gen-ui 协议、browser-use 工具层 scheme 白名单拒 gen-ui
  导航（双层隔离）。CDP 9229 + SSH 隧道实测，UA `yazcode/26.5.1`。
- **B IAB P4 自助管理（核心 PASS）**：新建——模板含 @match 裸域名与 frame 注入注记 →
  落盘 `~/.yazcode/userscripts/` → manifest `{enabled:false, pendingApproval:true}`
  （**无 sha256/enabled 写入**）→ 批准 → manifest 钉住所见 sha（与 Get-FileHash 逐字
  一致）→ 真实门户导航注入生效（探针 `data-accept2651-b1="applied"`）；导入——重名弹
  「覆盖/另存」（文案明示 .bak 备份），另存落 pending，同 ID 覆盖 → 单代 `.bak` 生成、
  **manifest 逐字节不变**、哈希失配停服（重导航探针零注入、对照组正常）；URL 安装——
  三段对话框（UI 明示 https-only/20MB/20s/5 跳），真实 https 拉取成功进入预览，非
  userscript 内容 parse_error 段 2 阻断（「metadata block missing」+ 安装按钮
  disabled），not_https / 内网 SSRF（「仅限公网地址」）/ 超时（「下载失败」）负向逐一
  拒绝，全程零落盘；编辑——行展开编辑器（Textarea + 内容指纹短码）改已批准脚本保存 →
  **manifest 逐字节不变** + 失配 → 停服 → 「重新批准」钉新 sha → 恢复注入；删除——
  有 GM 存储时双确认（确认②「同时删除脚本数据？」明示存储处理）→ 文件/manifest/GM
  存储三消，无存储单确认；`lastInjectedAt` 注入后出现、二次导航覆盖更新、进程重启清零
  （「尚未注入」占位）。
- **C 多目录回归（无 FAIL）**：侧栏分组/项目双视图与项目名标注、任务归属显示正常
  （PASS）；G1 盖章数据面完好——tasks 表 `project_id/root_path/execution_directories`
  三件套列在、26.5.0 盖章行完好、26.5.1 新会话落库语义正确（非项目任务
  `project_id=null`）；项目上下文端到端未重测（accept265-proj 项目已清理，26.5.1
  改动面不含 G1 路径），PARTIAL。

## 26.5.0 (2026-10-28)

- **IAB 用户脚本 P3：管理界面**（`docs/specs/iab-userscripts.md` P3 节，workwin 实战反馈
  驱动）：设置卡列表化（名称/版本/五色状态徽标/@match 域名/每行开关），待批准独立置顶栏，
  hash_mismatch 显眼 + 「重新批准」，parse_failed 露出 `detail` 失败原因，中文状态标签；
  运行时新增 `lastInjectedAt` 字段（match 实际服务时记录，纯内存重启清零），类型镜像链
  同步；`setEnabled` 回包与列表条目统一形状（合并口径单点化）。
- **G1 协议通道补齐**（`docs/specs/multi-root-projects.md`）：桌面 v4 草稿首发的项目归属
  固化——`projectContext` host 内部参数（仿 clientMode，不进 wire envelope），宿主 ACK
  accepted 后经 `prepareSession` 解析三件套，`sessionProjectContextRegistry` 按 sessionId
  登记，syncer 首次快照落库消费盖章。同日 y430p 复核 major-1 修正：键控由 workspaceKey 改
  sessionId（避免同 workspace 无关回源抢先误消费且错值不可自愈）。wire envelope 零改动
  （payload schema 形状断言锚定）。
- 附：`browser.userscripts.setEnabled` 文档返回形状按 26.4.0 实机实况对齐。

### 验收结论（2026-10-29，workwin 实机验收，通过）

- **发布判定**：A 全 PASS + B 核心 PASS + C 无 FAIL（C3 PARTIAL）→ v26.5.0 发布；
  draft 构建 run `40749705379` 全 job 绿。
- **三端哈希链**：CI `sha256.txt` = 源端（m5air）= workwin 目标端，`yazcode-26.5.0-win-x64.exe`
  = `07461fe52f238f414aea984e12ad212b36f26c21d09fef0d2997c654202b9c63`（154,228,951 字节）；
  静默升级后 DisplayVersion 26.5.0 / ProductVersion 26.5.0.0。
- **升级保留 PASS**：26.4.0 → 26.5.0 原地升级后 `embeddedBrowserUserscripts` manifest
  原样保留（`hide-ai-copilot` v1.1.0 serving 态 `{enabled:true, sha256:0a538a70…}` 逐字节
  一致），脚本文件、GM 存储与 OV hooks 0.5.23 全部保留。
- **A 基线回归（全 PASS）**：OV 接入插件 0.5.23 + MCP `tools/list` 24 工具握手（serverInfo
  openviking 1.30.0）；桌面 surface 60 技能含 visualize、CLI 直跑 60 技能无 visualize 且无
  可视化目录行注入；gen-ui 六类安全边界实机复现——正例渲染含高桥/滚动条/mark，`..\` 穿越、
  根外绝对路径、非 html、大写文件名均错误页零泄漏（根外为「未通过安全校验，已拒绝读取」
  变体），非法 host →「Invalid Gen UI URL.」。
- **B IAB P3 管理界面（核心 PASS）**：设置卡列表化（名称/版本/五色状态徽标/@match 域名/
  最后注入/每行开关），parse_failed 行露出 `detail`；待批准置顶分区——agent 命令面
  `setEnabled(true)` 仍仅落 `{enabled:false, pendingApproval:true}`（红线保持），用户卡片
  「批准」→ manifest 钉住所见 sha `6f770f4c…` → 真实门户导航双脚本注入生效
  （`data-hide-ai-copilot="applied"` + probe 标记）；已批准态 `setEnabled(true)` 幂等
  no-op（工具回包 `changed:false`、manifest 逐字节不变）；脚本内容变更 → 「哈希失配」红
  徽标 + 停服（重新导航 probe 零注入）+「重新批准」→ 回 serving 且新内容注入；
  `lastInjectedAt` 注入后以 epoch-ms 出现（`1793217043933`），二次导航覆盖更新、进程重启
  清零（「尚未注入」占位）。注记：任务书记录的 pending_approval 遗留态在部署前已被用户
  批准为 serving，待批准呈现与批准路径改由 `accept265-probe` 探针脚本全生命周期实测。
- **C 多目录 P3 UI + G1（核心 PASS，C3 PARTIAL）**：项目编辑器新建多 roots 项目全链路
  PASS（原生选目录经计划任务 UIA/Win32 驱动，`projects`/`project_roots` 落库 position 与
  is_primary 正确，侧栏项目名标注 + roots 徽标「2」）；**G1 桌面首发项目归属盖章实测
  PASS**——项目上下文新建任务后 tasks-index sqlite 行含 `project_id` / `root_path` /
  `execution_directories` 三件套（执行目录为附加 root JSON）；同 cwd 双项目草稿隔离未
  执行（共享主目录时侧栏按 workspaceKey=primary root 合并，UI 无独立切项目入口，与
  26.4.0 同为已知边界），无 FAIL 项。

## 26.4.0 (2026-10-26)

- **IAB 用户脚本 P2：agent 工具面 + 确认流 + 设置卡**（`docs/specs/iab-userscripts.md` P2 节）：
  agent 经 `browser.userscripts` 工具面获得 `list/reload/set_enabled` 三命令（shared strict
  schema → desktop handler → core facade → manifest → 插件 api.json v12 五层接线）；确认流
  方案 (a)——命令面 set_enabled 只落 `{enabled:false, pendingApproval:true}`，`enabled:true`
  在命令面物理不可构造（BrowserCommand 唯一入口为 host 运行时，构造性来源识别，经 y430p
  复核三路攻击验证）；用户批准经浏览器设置区新设置卡（approve-once-per-content，批准钉住
  用户所见 sha256——P2 复核 M1 修复，关闭「批准→首扫」窗口）；GM 存储健康徽标与
  hash_mismatch/pendingApproval 状态呈现；manifest schema 强制 `pendingApproval ⇒
enabled=false`（M4）。手机 Web 远控降级可用（远端 SettingService 信任路径）。
- **多目录项目 P3：UI 期**（`docs/specs/multi-root-projects.md` P3a-P3d）：项目状态底座
  （workspace→project 纯函数派生 + 读模型缓存，唯一持久所有者仍为 ProjectRepository）；
  项目编辑器对话框（新建/编辑/删除、epoch/alive 迟到防护，参考 ZCodium ProjectEditor 模式
  按本仓重建）；侧栏项目化（项目名标注 + roots 徽标 + 行菜单，分组口径保持
  workspaceKey=primary root 不另起炉灶）；文件提及跨 roots（@-mention 并发扇出附加目录）；
  草稿按 projectId 隔离。已知边界：桌面 v4 草稿首发的项目归属固化（G1）待协议通道补齐，
  已登记 spec；远端项目编辑入口待 P4。
- **构建入口 ZCODE\_\* 前缀级环境洗涤**：三个构建入口（buildCli/build-metadata/build-zcode）
  对宿主注入的全部 `ZCODE_*` 变量按前缀洗涤（CI 豁免保发布注入），构建输入确定性化——
  终结宿主运行时环境与仓库构建的三类冲突（staged 配置 schema 拒绝、版本烤入宿主版本号、
  构建环境翻转）。
- **IAB P2 复核 minor 修复**（y430p 复核：无 blocker/major，5 minor 中 3 项随批处置，
  M2/M3 informational 记录）。

### 验收结论（2026-10-27，y430p 实机验收）

- **发布判定**：A 全 PASS + B 核心 PASS（含 B1 环境注记）+ C PARTIAL 无 FAIL → v26.4.0 发布。
  台账回填走 artifact 路线（`1b2a0079`，重推后 licenses-notices + tests 双绿）；draft 构建
  run `40389095538` 全 job 绿。
- **三端哈希链**：CI `sha256.txt` = y430p 源端 = workwin 目标端，`yazcode-26.4.0-win-x64.exe`
  = `d20eb080f4fdebd1cd42ddfa66bd37092b6c0801e097cdb677be728b3ea2208e`（154,227,302 字节）；
  安装后 ProductVersion 26.4.0.0。
- **A 基线回归（全 PASS）**：OV 接入插件 0.5.23 + MCP `tools/list` 24 工具握手、服务端可达
  凭据通过；桌面 surface 技能清单含 visualize；CLI 直跑上下文无可视化目录声明注入、引用按
  纯文本输出；gen-ui 五类安全边界实机复现（根外/符号链接/超 5MB → 错误卡「未通过安全校验，
  已拒绝读取」，非 html/非法文件名 → 解析层「可视化引用无效，已跳过」），正例柱状图卡片
  正常渲染。
- **B IAB P2（核心 PASS）**：设置卡呈现 hide-ai-copilot serving/sha `3c49df95`（26.3.0 锚定
  保持）；确认流实测——agent 工具面 `setEnabled(true)` 仅落 `{enabled:false, pendingApproval:true}`
  且不注入（红线断言：命令面无 `enabled:true` 写入，manifest 落盘为证）；用户批准钉住所见
  sha `44a4ca4f` → serving 注入（标记页 title 后缀 + 注入 flag 出现）；脚本内容变更即
  hash_mismatch 停服（注入消失、卡片「内容已变更」徽标）；开关 patch 双向生效；
  `list/reload/setEnabled` 工具面可用。注记：门户页隐藏效果因 workwin 零信任内网通道失效
  未能本机复现（脚本 serving、sha 与 26.3.0 验收一致、P1 注入链路未改动，无回归依据）。
- **C 多目录 P3 UI（PARTIAL，无 FAIL）**：项目编辑器新建路径全链路 PASS（对话框语义、
  主目录标记、原生选目录、`saveProject` → ProjectRepository sqlite 落库 position/is_primary
  正确）；侧栏项目名标注 PASS（工作区按 primary root 关联显示项目名）；编辑模式对话框打开
  PASS。未执行（环境阻塞，非产品缺陷）：第二 root 添加与 roots 徽标、同 cwd 双项目草稿
  隔离、@-mention 附加 root——headless 控制台 200% DPI 下原生对话框自动化受限且窄视口
  触发移动布局，本地无 FAIL 项。
- **遗留记录**：`browser-userscripts.md` 声明 `setEnabled` 返回 `{scriptId, changed, status}`
  （status 为六值枚举字符串），实机返回 status 为完整状态对象——文档契约偏差，随下批修正；
  命令 schema 边界（strict 拒绝/空 scriptId/非布尔）由单测覆盖（tests 绿）。

## 26.3.0 (2026-10-25)

新批次（y 位）：内嵌浏览器用户脚本 + 多目录项目 P2。

- **IAB 内置用户脚本（monkey 类）P1**（`docs/specs/iab-userscripts.md`）：分区级
  session preload（Electron 41 `registerPreloadScript`，单一 runtime、内容全走 IPC），
  `~/.yazcode/userscripts/*.user.js` 按 `==UserScript==` 元数据与 @match 注入；
  GM\_\* 最小集（GM_info/addStyle/getValue/setValue/deleteValue/listValues，同步语义）；
  信任门：发现≠启用、首扫 sha256 锚定、内容变更即失活、grant fail-closed、存储仅主
  frame 可用（对齐 Tampermonkey 的全 frame 注入语义，存储面收紧）。实测：真实侧栏
  全链路 PASS，快照 8160→4944 字节（-39.4%）、动作元素 16→8（-50%），硬刷新免疫
  （立项原始痛点：临时 CSS 补丁不再随刷新失效）。
- **多目录项目 P2**（`docs/specs/multi-root-projects.md`）：协议三通道
  `additionalDirectories`（session create / resume / V4 冷恢复，strict zod max 256）；
  CLI 白名单接线——只进 skills/commands/subagents 发现（namespace=basename）与
  env-info 展示，配置装配零流动（审计测试含流动级断言与 18 引用点集合相等）；
  L1 收敛：executionDirectories 空数组=固化显式空，与「无固化值」区分，冷恢复不回落。
- **services 根 barrel browser-safe 修复**：三个带 node:\* 顶层依赖的值导出移出根
  barrel（dev renderer 黑屏回归，其中 openvikingService 自 26.0.0 起即带伤）；新增
  browser-safe 静态守卫（services+shared 双 barrel，覆盖动态 import() 与单双引号）。
- **CLI 构建对宿主运行时环境免疫**：buildCli 剔除宿主注入的 builtin 配置路径变量，
  `build:cli` 不再被宿主 staged 旧 schema 配置打红。
- **批次一复核处置**（y430p 复核：BLOCKER 0 / MAJOR 3 / MINOR 15）：3 MAJOR 全部
  落地（守卫动态 import 口径、spec 因果重写、审计流动级升级），可直修 MINOR 随批
  处置（@match 通配上限、存储损坏显式失败、scriptId 路径段判定、V4 错版措辞）。

### 验收结论（2026-10-26，workwin 实机，通过）

实机验收于 workwin（Windows x64）完成，安装源为本次发布产物。三端安装包 SHA256：
win-x64 `73429f62…fffb`（实测安装源）、mac-arm64 `2f57f21a…326c`、
linux-x86_64 `b45feccd…5283`、linux-arm64 `5a52923e…95fc`。A/B/C 三项全部通过，发布放行。

- **A 安装与集成 PASS**：计划任务方式启动，UA `yazcode/26.3.0 Electron/41.0.3`；
  OpenViking 集成 0.5.23 实机握手 `tools/list` 24 工具、hooks 四事件注入；桌面会话
  技能清单 60 项含 visualize，CLI 直跑 60 项无 visualize（门禁双向验证）；gen-ui
  五类安全边界全过（合法 200 + 测高桥 postMessage、路径穿越/根外绝对路径/非 html/
  非法 host 全拒且无内容泄漏）。
- **B IAB 用户脚本实战 PASS**：目标为真实工作门户（安徽电信 EDA，
  `https://nlkf-eda.anhuitelecom.com:11050`，自签证书经「设置 → 浏览器 → 安全」放行）。
  发现≠启用（fail-closed）、首扫 sha256 锚定由 app 写回、真实页 document-start 注入
  （落盘 readyState=loading）、主世界 GM\__ 六函数全隔离、GM 存储往返落盘、硬刷新免疫
  （Page.reload 后 preload 自动重跑，bootCount 递增为证）、快照瘦身 -19.1% 字节 /
  -43% 动作元素；隐藏选择器 `.assistant-iframe, iframe[src_="ai-copilot"]` 取自门户
  真实 bundle 渲染函数。注记：门户票据过期，登录态面板本体未活体验证，隐藏有效性以
  真实页注入 + 合成面板节点 + 快照差分证实（详见验收记录）。
- **C 多目录白名单 PASS**：手驱 app-server `session/create` 携 `additionalDirectories`
  后，session 级技能目录 61 项含附加目录 marker 技能（id 路径可证）；无附加目录的
  对照 session 60 项、零泄漏。commands/subagents/env-info 消费面与配置装配零流动由
  仓库审计测试覆盖（未逐一实机外测）。

## 26.2.3 (2026-10-25)

- **修复 OpenViking MCP 代理拉不起的安装器缺陷**（2026-10-25 workwin 事故根因）：安装器
  把 MCP stdio command 写成 `process.execPath`（Electron 应用本体），子进程启动的是
  yazcode GUI 而非 mcp-proxy.mjs——stdout 混入应用日志、无 JSON-RPC 响应、单实例合入后
  退出，表现为会话内 `openviking` 服务器 `Connection closed`、OV 工具全断（hooks 不受
  影响，形成「hooks 装载但工具缺失」半开态）。修复：command 附带
  `ELECTRON_RUN_AS_NODE=1` 以 node 模式执行（workwin 实测打包 exe 支持，node 24.14）。
- **安装期 MCP 握手自检**：install 写盘后用最终落盘的 command+args+env 真跑一次
  `initialize → tools/list` 握手，失败即回滚本次 CLI 配置写入并显式报错——半开态在
  安装当场暴露，不再存活数天。事故记录与复现：workwin 侧任务书
  `http://192.168.5.7:6157/workwin/ov-mcp-yazcode-fix-1025`。
- **sqlite schema 只增契约门禁**（T2，`docs/specs/sqlite-schema-contract.md`）：app
  tasks-index 与 CLI session-store 两个用户数据库纳入只增契约——删列/改约束/无默认值
  NOT NULL 新列/索引删除在 `db:schema:check` 当场变红；基线由迁移产物生成、git base
  防篡改、破坏性变更必须 `db:schema:update` 显式刷新进 review。接入 `verify:pre-push`
  与 CI 同口径。

## 26.2.2 (2026-10-25)

- **内置 OpenViking 客户端集成同步到上游 v0.5.2（integration 0.5.21 → 0.5.23）**：hook 锁
  状态文件路径改经 `withAgentHookLock` 回调传给 host；共享库四件增强——`config-schema`
  新增 `recallEventsDecayProtection` 旋钮（默认空＝关）、`pending-queue` pending 写入回放、
  `recall-core` 跨分支捕获与 recall 上下文归属、`agent-hook-runtime` 配套一行；vendored
  README 与测试文件跟随上游。
- `lib/ov-http.mjs` 保留 yazcode 本地版（v26.0.7 错误处理加固）；上游 v0.5.2 未改此文件，
  台账 provenance 已显式登记该例外。服务端 0.5.2 已于 2026-10-24 部署，本版本为可选增强
  对齐，回滚双向兼容。
- 修复 vendor 漂移检测两个缺陷：深层文件被按父目录错映射成上游扁平路径，产生大量幻影
  A/D（现按映射根截取，附回归测试并接入根测试门禁）；此前同步验证依赖「基线＝latest
  短路」，完整比对从未真正执行。`vendor-openviking-check` CI 自 10-23 起的红灯恢复可信。
- oxfmt 忽略清单补 26.1.0 改名后的 ops 技能目录与 `vendor/**`——vendored 代码不参与本仓
  格式化，防止重排破坏与上游的 blob 一致性。

## 26.2.1 (2026-10-21)

- **内置 OpenViking 客户端集成同步到上游 v0.5.1.1**：上游修的是「后续 session commit
  生成的记忆无法被 find/search 检索」，正命中记忆召回路径。同步内容为增强而非破坏性
  变更——脱敏规则扩展到工具输入与输出、`OPENVIKING_EXTRA_HEADERS` 支持、2xx 非 JSON
  响应防御、召回排除 URI 链路打通、CRLF 兼容、召回压缩 prompt 优化。
- 集成版本标记 0.5.14 → 0.5.21，与上游模板保持一致。
- 裁剪范围不变：非 zcode host 与上游测试辅助目录仍不随包分发。

## 26.2.0 (2026-10-18)

- **会话内联可视化（gen-ui P1，只读渲染链）**：agent 产出的可视化 HTML 可直接在会话内
  渲染为内联卡片，高度随内容自适应。引用格式为助手最终回复独占一行的
  `::visualize{"path":"<绝对路径>.html"}`；输出根由桌面主进程计算（数据目录下
  `visualizations/`）并经环境变量下发给 CLI 进程，模型不能自行选择路径。
- **安全边界**：主进程是唯一授权点——校验输出根、拒绝符号链接、仅普通文件、≤5MB，
  越界时渲染错误态卡片而非暴露文件；渲染 iframe 只开 `allow-scripts`（无同源、弹窗、
  顶层导航）；片段可从 CDN 白名单加载脚本，本地资源域留待后续版本。
- 桌面会话无条件携带 Interactive views 上下文；CLI 直跑不注入输出目录，引用按普通文本
  渲染；visualize 技能只在桌面会话可见。
- 契约先行：新增 `docs/specs/gen-ui-inline-visualization.md` 记录引用格式、输出目录
  约定、安全边界与验收场景。

## 26.1.4 (2026-10-16)

- **模型速度展示修复**：此前「速度」标签从未生效（缺渲染出口与轮询启动参数），现已补齐；
  速度标签同时补上整轮处理时长（如 45s / 1m30s）。
- 整轮时长的动作行渲染已回退——该信息统一由「已工作」标签承载，避免重复展示。
- 供应商归一化条件放宽为「非 anthropic 全归一」，诊断信息带 providerKind，便于定位
  中段 system 未被归一时的分层问题。

## 26.1.3 (2026-10-15)

- **openai-compat 中段 system 前移归一**：严格模板后端返回 400 的修复。归一化诊断标记
  透传到 runner 层，定位被绕过的具体分层。
- 桌面端补记主窗口 renderer 死亡事件日志——此前关闭内嵌浏览器标签会导致整应用退出
  且无法取证。

## 26.1.2 (2026-10-13)

> 本版本**未公开发布**：构建时 linux-arm64 产物缺失，release 按「任一平台产物缺失则
> 保持 draft」的设计未发布。下方内容随 26.1.3 一并交付。

- **browser-use cookies 读写工具**（get/set，跨后端 session 注入）。
- 新增 vendor/openviking 上游漂移检测（定时比对上游 latest release 的 examples 目录）。
- README 按「底座 / 从其他仓库引入 / yazcode 自研」重新梳理，并新增 CHANGELOG。

## 26.1.1 (2026-10-12)

- **视觉桥接（Vision Fallback）原生化**：主模型不支持图片输入时（not multimodal 类错误），
  自动把消息中的图片交给用户配置的 fallback 视觉模型转成文字描述并重试一次；无视觉事实
  缓存（进程 + 落盘）免后续试错；未配置时错误增强指引、桥接失败占位降级不挂死 turn。
- 模型设置：视觉桥接独立设置区（与接入端点模块平级）；fallback 选择器只列勾选了图片
  输入的模型。
- 模型设置：「自定义供应商」更名「接入端点」。

## 26.1.0 (2026-10-11)

- **引入上游 3.15.1 的官方办公插件**（Z.ai 重新以 Apache-2.0 发布）：pdf / documents /
  spreadsheets 三插件随包分发、默认启用，提供排版工作流（报告 / 创意海报 / LaTeX 简历）、
  docx-js 创建与设计系统、图表与 VBA 模板，配套 `visual-judge` 渲染质检子代理。
- MiniMax 衍生办公技能改名退居（`pdf-ops` / `docx-redline` / `xlsx-ops`），与官方插件按
  意图互补路由（造新的走插件、改旧的走 ops）；`pptx` 保留 MiniMax 版。

## 26.0.7 (2026-10-11)

- 内置 OpenViking 客户端运行时同步上游 v0.5.0（hooks 超时修复、Windows 斜杠路径匹配等）。

## 26.0.6 (2026-10-11)

- 吸收 axiom-desu 的两项修复：http.request 回调构造越界 Response 导致 agent 进程被带走；
  上游 3.15.1 白拿修复（事件驻留内存泄漏、Claude 子代理识别）。CUA 技能文本与
  @trycua/cua-driver 0.28.2 对齐。

## 26.0.5 (2026-10-10)

- 服务商级 **TLS 证书钉扎**（`tlsCaPath`）：导入自签证书（DER 自动转 PEM），按 origin
  缓存 undici Agent 并做指纹比对回退（IP 直连 + 无 IP SAN 场景）；与「跳过校验」三层互斥。
- 模型设置：SSL 高级设置折叠区（默认收起、启用带徽标）。

## 26.0.4 (2026-10-10)

- 修复 `ProviderApiConfig` 值类剥落 TLS 字段导致钉扎/跳过配置不生效的问题。

## 26.0.3 (2026-10-10)

- 服务商级「跳过 TLS 证书校验」（`allowInsecureTls`）：Node fetch 不读 Windows 证书库，
  自签内网网关按端点显式放行，无全局开关。

## 26.0.2 (2026-10-09)

- 内嵌浏览器（IAB）下载静默落盘：不再弹「另存为」，自动保存 `Downloads/yazcode/`
  （重名加序号，fail-open 回退对话框）。

## 26.0.1 (2026-10-09)

- 修复 26.0.0 桌面启动卡死：renderer 打包图引入 Node `os` 顶层调用导致 React 不挂载
  （CDP 实锤定位）；`paths.ts` 改惰性求值，并新增「公共入口不得在初始化期触碰 node:os」约束。

## 26.0.0 (2026-10-08)

- **年份号段版本线起航**（`26.y.z`）。
- **记忆提供方三选一**：内置文件记忆 / OpenViking（语义召回 + 自动沉淀）/ 不启用，
  三态互斥、无静默回落；内置 Apache-2.0 的 OpenViking 客户端集成运行时
  （`vendor/openviking/`）与安装服务（连接校验含数据面验证）。
- `typecheck:cli` 扩展到全部 13 个 CLI 子包（此前 bootstrap 三处类型错误骗过本地门禁）。
