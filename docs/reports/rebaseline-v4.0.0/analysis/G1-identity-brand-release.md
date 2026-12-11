# G1 身份 / 换牌 / 发行 / 许可 / 仓库配置 —— 重基线到上游 v4.0.0 的特性分析

> 只读调查。对照检出：OURS = `/private/tmp/yaz-v4-analysis/wt-main`（main `13c7db62b`），V4 = `/private/tmp/yaz-v4-analysis/wt-v4`（zai-org/ZCode v4.0.0 `a4b444514`）。
> 行号写作 `[OURS 路径:行]` / `[V4 路径:行]`。提交短 sha 均可用 `git -C /Users/yachen/Code/yazcode show <sha>` 复核。
> 「已确认」= 读过文件 / diff / git 历史；「推断」= 由已确认事实推出、未实跑验证。本次全程未运行任何构建或测试。

## 0. 口径

- 候选清单 `groups/G1-identity-brand-release.tsv` 共 **247** 个路径：LOCAL_DELTA 183、OURS_ONLY_NEVER_UPSTREAM 63、UPSTREAM_BLOB_REMOVED_UPSTREAM 1；其中 `conflictHunks>0` 的 **75** 个（三方合并模拟有冲突块），75 个里 **66** 个在 `real-v2.json` 有「需人判」的真实冲突块（另 9 个模拟自动合并干净）。
- 清单是关键词粗筛，含大量**误入**：OpenViking / 多目录项目 / 去官方化 / RTL / fa-IR / CUA 的文件也因含 `ZCode`、`.zcode`、`yazcode` 字样被收进来。本报告对这些文件只判「换牌行」的归属，冲突块本体指向其主归属组。
- 源码统计口径（除特别说明）：`packages/**` 与 `apps/zcode-cli/packages/**`，排除 `node_modules`、`dist`、`*.md`、`*.test.*`、`*.spec.*`、`tests/`、`test/`、`fixtures/`、e2e。该范围 OURS 4,107 个文件，V4 6,400 个；其中 V4 独有的部分在附录 B 单独统计。
- 「上游新增文件」= V4 有而 OURS 没有的路径，共 12,432 个（`git ls-files` 差集；全局事实里的 12,289 个「本仓从未有过」是它的子集）。

---

## 1. 特性清单

G1 清单按路径归为 7 桶（每桶给 TSV 口径的 LOCAL_DELTA / OURS_ONLY / 冲突数）：

| 桶 | 文件 | LOCAL_DELTA | OURS_ONLY | 冲突 | 其中 V4 已不存在 |
|---|---|---|---|---|---|
| 数据根 / 环境变量换牌（散布） | 124 | 111 | 13 | 42 | 14 |
| 桌面壳 / 去官方化 / UI 文案 | 61 | 47 | 14 | 17 | 16 |
| 发行链 / 命名 spec | 18 | 0 | 18 | 0 | 18 |
| 许可与台账 | 12 | 8 | 4 | 7 | 4 |
| 内网 / 构建定制 | 10 | 8 | 1 | 3 | 3 |
| 仓库配置 | 10 | 9 | 1 | 6 | 1 |
| 误入（OpenViking / 上游评估文档） | 12 | 0 | 12 | 0 | 12 |

换牌在全仓的实际触达面（比 G1 清单宽，按 token 统计，源码口径）：

| token | 文件 | LOCAL_DELTA | 本仓独有 | 有冲突 | V4 中仍存在 |
|---|---|---|---|---|---|
| `.yazcode`（数据根） | 87 | 80 | 7 | 30 | 79 |
| `YAZCODE_`（环境变量） | 20 | 16 | 4 | 13 | 16 |
| `yazcode`（词） | 137 | 120 | 17 | 42 | 117 |
| `yazcode://` | 9 | 9 | 0 | 2 | 9 |

### F1 数据根 `~/.yazcode` 与一次性迁移

- **是什么**：用户级数据根从 `{dataBaseDir}/.zcode` 改为 `{dataBaseDir}/.yazcode`。常量在 `packages/shared/src/data-root.ts`（`ZCODE_DATA_ROOT_DIR_NAME = ".yazcode"`，`LEGACY_DATA_ROOT_DIRS = [".zcodium", ".zcode"]`，`LEGACY_MIGRATION_MARKER_FILE = ".migrated-to-yazcode"`，[OURS data-root.ts:9-19]）。`migrateLegacyZCodeDataRoot()`（[OURS packages/services/src/paths.ts:95-135]）把旧根**复制**（不移动）到新根：同卷 staging + `renameSync` 原子落位、旧根写标记、失败不阻断启动下次重试、全树排除 `*.sqlite(-wal|-shm)`。另含 **env 锁**：`ZCODE_DATA_BASE_DIR` 生效时 `setDataBaseDir()` 变 no-op（[OURS paths.ts:38-61]），防止设置文件把 dev/E2E 隔离实例拉回真实数据目录。
- **为什么（用户可见目的）**：与官方 ZCode 客户端的 `~/.zcode` 命名空间隔离，双方互不读写对方凭据 / 配置 / 会话（dev 实例污染事故的根因）[OURS docs/specs/zcodium-data-root.md:5-13]。
- **来源**：全部 yazcode 时代。`c0e510589`（2026-10-02，`~/.zcode → ~/.zcodium`，92 文件）→ `d0d52b539`（2026-10-03，→ `~/.yazcode`，两级 legacy）→ S1 修复（2026-11-03，排除带迁移账本的 sqlite）。
- **涉及文件**：见上表 `.yazcode` 行；G1 清单内 124 文件（含 F2）。注意本仓现行换牌有漏网：按字面即确定的口径仍有 21 行 / 12 文件引用用户级 `~/.zcode`（附录 B 确定性口径表、附录 D-10 ~ D-12）。

### F2 `YAZCODE_` 前缀对外环境变量与兼容层

- **是什么**：17 个对外契约变量前缀改名，名单在 `RENAMED_EXTERNAL_ENV_KEYS`（[OURS packages/shared/src/env-names.ts:53-71]）。兼容层 `readExternalEnvVar`（新名 > `ZCODIUM_` 过渡名 > `ZCODE_` 旧名，读到旧名打一次性弃用警告）、`writeExternalEnvVar`（新名 + 旧名双写）。
- **已确认的实现与 spec 的偏差**：spec 写「读取端：新名优先旧名兜底；进程内写入端：新名 + 旧名双写」[OURS docs/specs/p1a-external-env-renames.md:28-37]。实际生产代码里 `readExternalEnvVar` 只有 **6 个调用点**（`ZCODE_DATA_BASE_DIR` ×3：services/paths.ts:18、cli/provider-runtime-env.ts、zcode-server-cli/runtime/paths.ts；`ZCODE_STORAGE_DIR` ×2：cli/env.ts、cli/sea-runtime-tools.ts；`ZCODE_CONVERSATION_SHARE_WEB_URL` ×1），`writeExternalEnvVar` **0 个生产调用点**（只有 `packages/shared/test/env-names.test.ts` 用）。源码（含 `scripts/`，不含兼容层调用行）里对这 17 个旧名另有约 100 处直接引用，其中一部分是名单 / 白名单的定义本身，其余是对旧名的直接读取（如 `ZCODE_BASE_URL` 17 处、`ZCODE_PLUGIN_ROOT` 11 处）。兼容真正靠的是**入口归一**而不是逐读取点包裹：[OURS packages/desktop/src/main/desktopRuntimeEnv.ts] 给子进程双写 `YAZCODE_DATA_BASE_DIR + ZCODE_DATA_BASE_DIR`；[OURS packages/shared/src/zcodeEndpoint.ts] `pickProductEndpointEnv` 把 `YAZCODE_*` 映射回 `ZCODE_*`；[OURS packages/shared/src/intranetDefaults.ts:34] `YAZCODE_DEPS_BASE_URL || ZCODE_DEPS_BASE_URL`。
- **来源**：`0a04b2bb2`（2026-10-02，`ZCODE_ → ZCODIUM_`，24 文件）→ `d0d52b539`（→ `YAZCODE_`）。
- **涉及文件**：见上表 `YAZCODE_` 行。

### F3 用户可见产品命名

- **是什么**：产品名 `ZCode → yazcode`，覆盖 bin 名、deep link、i18n 文案、桌面壳（标题 / 托盘 / 关于 / 菜单）、Linux `.desktop`、安装器文案与产物名、README。完整 token 映射见**附录 A**。
- **为什么**：独立产品线，不与官方客户端混淆。
- **来源**：ZCodium 时代两步（`4d811fc1a` 2026-09-21「ZCode Open Audit」、`de3eb92bc` 2026-09-21「rename the project to ZCodium」、`326327498` 2026-09-22）→ yazcode 时代（`97c5e168b` 2026-10-02 P0、`d0d52b539`）。
- **涉及文件**：`yazcode` 词 137 文件、`yazcode://` 9 文件（见上表）。UI i18n 两个主 locale 的 key 级三方分析（单行键值对口径，en 7,009 键 / zh 7,677 键）：上游未动、本仓只做换牌的键 27 / 39 个；上游未动、本仓有本地改动的键 36 / 57 个；**两边都改、需人工的键只有 11 / 11 个**（`login.description`、`webRemoteControl.description`、`genUi.*`、`bots.allowedWorkspaces.*`、`conversationShare.import.notFound` 等）；上游已删的键 218 / 236 个；本仓独有新键 163 / 183 个。

### F4 桌面身份与自动更新

- **是什么**：
  - 桌面产品身份集中在 `packages/desktop/scripts/desktop-product-identity.mjs`：`appId "dev.yazcode.app"`、`productName "yazcode"`、`linuxExecutableName / linuxPackageName "yazcode"`（Preview 同理加 `.preview` / `-preview`）[OURS :8-24]；V4 是 `dev.zcode.app` / `ZCode` / `zcode` [V4 :8-24]。
  - 自动更新指向自家 GitHub Releases：`electron-builder.config.js` `publish: { provider: "github", owner: "yachen4ever", repo: "yazcode" }` [OURS :792-798]；`autoUpdater.ts` `applyUpdateProvider` 用 `provider: "github"` + `allowPrerelease = true` [OURS :747-769]。
  - 官方强更 / 配置服务退役：`forceUpdateGuard.ts` 本仓是 40 行空壳（`maybeBlockStartupForForceUpdate` 恒返回 `{ blocked: false }`）[OURS 全文]；V4 是 267 行，依赖官方 `/api/v1/client/configs`。
  - 远端资产（WSL/SSH/Docker 远端 runtime）源指向本仓 GitHub Release：`remoteCdn.ts` 三级顺序（用户覆盖 > 构建内置自有源 `__YAZCODE_REMOTE_ASSET_CDN_BASE_URL__` > 受 marketplace 开关把关的官方 CDN）[OURS remoteCdn.ts:30-52]；构建侧 `scripts/prepare-prebuilds.mjs` → `scripts/publish-remote-assets.mjs`（扁平布局 + `zz-` 前缀）。
- **来源**：ZCodium（`17c77f0e6` 2026-09-21 自动更新指向自家 Releases、`87e0a0ead` 2026-09-28 远端资产走 GitHub Releases、`de3eb92bc` 改名）+ yazcode（`d0d52b539` 二次改名；2026-11-25「fix(build): Windows zip 解压改用 .NET ZipFile 静态方法」等）。
- **涉及文件**：`packages/desktop/electron-builder.config.js`（TSV 3 块冲突）、`packages/desktop/src/main/{autoUpdater,forceUpdateGuard,forceUpdatePrompt,remoteCdn,about,aboutWindow}.ts`（`autoUpdater.ts` TSV 18 块、其中需人判的真实冲突块 16）、`packages/desktop/tsup.config.ts`、`packages/desktop/scripts/desktop-product-identity.mjs`、`packages/server/src/remote/{deploy,remoteAssetCache}.ts`、`scripts/{prepare-prebuilds.mjs,prepare-prebuilds.sh,publish-remote-assets.mjs}`、图标 12 个、DMG 素材 2 个。

### F5 发行链

- **是什么**：
  - `.github/workflows/` 共 9 个，**全部本仓独有**。`release.yml`（559 行）：手动触发 → 校验版本 → 推 tag + 建 draft release（内嵌双语安装说明 + 自动生成 changelog）→ 4 个并行 job（CLI / 桌面 4 平台 / 远端资产）上传 → checksums 合并 `sha256.txt` → 全部成功才公开。
  - 版本体系 `26.y.z`：y = 引入上游变更的批次，z = 纯内部迭代 [OURS CHANGELOG.md:3-12]。
  - `CHANGELOG.md`（本仓独有，手写「验收结论」体）；`.github/changelog-zh.json` + `scripts/render-release-changelog.mjs`（ZCodium 时代：脚本 2026-09-29 `a7b1f23a2` 引入，翻译表 2026-09-30 最后更新，此后未动）。
  - `.release-it.mjs` 与 `scripts/release-it/changelog-writer.mjs`：**与 V4 逐字节相同**，是 U0 继承物，不是本仓定制。
- **来源**：ZCodium（`3423a9b04` 2026-09-22 日期式审计版本、`a7b1f23a2` 双语 changelog、`0c4e115c2` checksums）+ yazcode（`92b3be191` 2026-10-03 独立版本体系 1.y.z → 2026-10-09 起 26.y.z；`release.yml` 累计 34 个提交）。
- **涉及文件**：18 个，全 OURS_ONLY。

### F6 许可与台账

- **是什么**：
  - `LICENSE` = MIT（`Copyright (c) 2026 ZCodium contributors`，21 行）+ `LICENSE-APACHE`（上游 Apache-2.0 原文 202 行）；根 `package.json` `"license": "MIT"`。
  - `NOTICE.md`（英文，74 行）+ `NOTICE.zh-CN.md`（中文）：上游 NOTICE 的英译 + 中文版拆分。
  - 许可台账：`scripts/licenses.mjs`（生成器 + 门禁）、`third-party/{copied-components,npm-overrides,embedded-components,inventory}.json`、`THIRD-PARTY-NOTICES.md`（49,026 行）、`third-party/upstream/` 快照（80 个）；`.github/workflows/licenses-notices.yml`（179 行）。
- **来源**：ZCodium `3f13140b7` / `0a97c3849` / `db1c476a8` / `3cefd7b96`（均 2026-09-22）+ yazcode 迭代（`PROD_WEAK_ALLOW` 2026-10-06、台账多次重生成）。
- **涉及文件**：12 个（LOCAL_DELTA 8 / OURS_ONLY 4 / 冲突 7）。

### F7 仓库配置

- **是什么 / 来源 / 与 V4 的差异**：见第 2 节逐文件表。G1 清单内 10 个（LOCAL_DELTA 9 / OURS_ONLY 1 / 冲突 6）。

### F8 内网 / 发行构建定制

- **已确认的纠偏**：`scripts/intranetDefaults.mjs` 与 V4、U0 **三方逐字节相同**；`INTRANET_MACHINE_HOST` 是**上游自带机制**（`DEFAULT_INTRANET_MACHINE_HOST = ""` 两边一致），不是本仓定制。本仓在内网这块的全部差异是 `packages/shared/src/intranetDefaults.ts` 的 3 行（类型加 `YAZCODE_DEPS_BASE_URL`、解析时 `YAZCODE_DEPS_BASE_URL || ZCODE_DEPS_BASE_URL`）。注意该文件里资产服务路径段 `/zcode` 未改 [OURS :21-22,44]。
- **其余定制**：`scripts/prebuilt-binary-extract.mjs` Windows zip 解压改用 .NET `ZipFile::ExtractToDirectory`（修 GitHub windows-latest 升到 PS 7.5 / .NET 10 后 `Expand-Archive` 重载回归）；`scripts/build-zcode.mjs`（`packageDirName "yazcode"`、随包分发 4 个许可 / 声明文件、宿主注入面剥离）；`scripts/zcode-distribution/installer.mjs`（安装到 `~/.yazcode/runtime`、bin `yazcode`）；`scripts/mise-run.mjs`（Windows 下不再把 `pnpm` 换成 `pnpm.cmd`）；宿主注入面剥离三件套 `scripts/host-env-boundary.mjs`、`packages/shared/src/hostEnvBoundary.ts`、`packages/desktop/src/main/desktopHostEnvBootstrap.ts`（V4 **无等价物**，V4 只在 `packages/desktop/scripts/ensure-e2e-desktop-build.mjs` 里对 e2e 构建做局部归一）。
- **来源**：全部 yazcode 时代（2026-10-03 ~ 11-25）。
- **涉及文件**：G1 清单内 10 个（LOCAL_DELTA 8 / OURS_ONLY 1 / 冲突 3）。

### F9 ZCodium 时代遗留 workflow 与 changelog 渲染

- `upstream-audit.yml`（292 行，`cron */30 * * * *`）：脚本内**硬编码向 `ZCodium-project/ZCodium` 写 issue**、提示词自称「ZCodium 仓库的上游审计机器人」[OURS :32,109,113,167]。`assistant.yml` / `assistant-review.yml`：PR 与评论触发的 opencode 机器人（`anomalyco/opencode/github@latest`，`OPENCODE_PERMISSION '{"*":"allow",…}'`）。`audit-pr-closed.yml` 配套。四个文件 2026-10-02 之后均未改动。
- 这些 workflow 在 `yachen4ever/yazcode` 仓库的 GitHub Actions 里是启用还是禁用，属于仓库外事实，**本次无法验证**。

---

## 2. 上游 v4.0.0 现状

### 2.1 数据根（F1）

| 位置 | V4 现状 |
|---|---|
| `packages/services/src/paths.ts:47-49` | `getZCodeDataRootDir()` 返回 `join(getDataBaseDir(), ".zcode")`；**无迁移逻辑** |
| 同文件 `:15-16,33-44` | `envDataBaseDir` 直读 `process.env.ZCODE_DATA_BASE_DIR`；`defaultDataBaseDir` 是模块级 const；`setDataBaseDir` 无 env 锁 |
| 同文件 `:66-68` | **新增** `getCredentialsFilePath()`：`readAssignedCredentialsFile(process.env) ?? join(getAppConfigDir(), "credentials.json")` |
| 同文件 `:77-85` | **新增** `resolveAgentUserInstructionsHomeDir` / `getAgentUserInstructionsFilePath` → `{home}/.zcode/AGENTS.md`，注释要求与 CLI adapter「保持完全一致」 |
| 同文件 `:261-265` | **新增** `getProviderWorkspaceConfigDir()`：`ZCODE_AGENT_RUNTIME.nativeConfigDir` 或 `{dataBaseDir}/.zcode/cli` |
| 同文件 `:272-274` | `copyDataDirectory` 硬编码 `.zcode` |
| `packages/shared/src/managed-worktree/layout.ts:7` | **新增**第二套用户级根：`MANAGED_WORKTREE_HOME_SEGMENTS = [".zcode", "worktrees"]` |
| `packages/server/src/source-server/sourceServerProbe.ts:24-25`、`transportAdapter.ts:168-170,260` | **新增**远端 Source Server 布局 `~/.zcode/server`、`~/.zcode/server/bin/zcode` |
| `packages/services/src/data-sync/{command,hook,skill}DataSync.ts` | **新增** `join(resolveUserHomeDir(), ".zcode", …)`（取代旧 skills/hooks/mcp 散落写法） |
| `apps/zcode-cli/packages/adapters/src/context/index.ts:269` | 仍是 `join(resolveUserHomeDir(env), ".zcode", "AGENTS.md")` |

### 2.2 环境变量（F2）

V4 没有任何改名机制。V4 新增的对外 / 半对外变量：`ZCODE_CREDENTIALS_FILE`（`packages/shared/src/credential-security`，Desktop 启动时会主动删除 [V4 packages/desktop/src/main/desktopDataBaseDirBootstrap.ts]）、`ZCODE_PRODUCTION_BASE_URL` / `ZCODE_TEST_BASE_URL` 与 `ZAI_PRODUCTION_*` / `ZAI_TEST_*`（[V4 .env.development、.env.production]、[V4 packages/desktop/vite.config.ts]）、`ZCODE_APP_VERSION_ENV`、`ZCODE_BUILD_COMMIT_ID_ENV`、构建期 define `__ZCODE_REMOTE_CDN_RELEASE_ROOTS__`（取代 `__ZCODE_CDN_BASE_URL__`）。

### 2.3 产品命名（F3）

V4 全部仍为 ZCode：`CLI_COMMAND_NAME = "zcode"` [V4 apps/zcode-cli/packages/cli/src/process-name.ts:1]、`bin: { zcode: "./dist/zcode.cjs" }`、`appId "dev.zcode.app"`、deep link 三处一致为 `zcode`（[V4 desktopDeepLinkUrl.ts:1-2]、[V4 desktopOAuthDeepLink.ts:405]、[V4 desktopLinuxDeepLinkRegistration.ts:12]）。UI locale 集合变为 5 个：`SUPPORTED_LOCALES = ["zh-CN","en-US","ja-JP","ru-RU","ko-KR"]` [V4 packages/shared/src/protocol.ts:80]，并新增整套 locale 基础设施（`LOCALE_NATIVE_NAMES`、`resolveLocaleFromLanguageTag`、`uiLocale` 落盘字段与降级兼容）[V4 packages/shared/src/locale.ts]。本仓是手写联合 `Locale = "zh-CN" | "en-US" | "fa-IR"` [OURS protocol.ts:76]。

### 2.4 桌面身份与自动更新（F4）

- 自动更新改为**服务端清单 provider**：`autoUpdater.setFeedURL({ provider: "custom", updateProvider: ManifestUpdateProvider, endpointOrigin: DEFAULT_ZCODE_ENDPOINT_ORIGIN, deviceMid, resolveZcodeJwtToken, resolveReleaseChannel })` [V4 autoUpdater.ts:922-958]；`manifestUpdateProvider.ts` 275 行（本仓不存在）。V4 `autoUpdater.ts` 2,261 行，本仓 1,854 行。
- 远端资产源改为**有序候选列表**：`REMOTE_CDN_RELEASE_ROOTS = { domestic: cdn.codegeex.cn…, overseas: cdn-zcode.z.ai… }` + 构建期注入 `__ZCODE_REMOTE_CDN_RELEASE_ROOTS__`，按 locale / 时区决定国内优先 [V4 remoteCdn.ts:5-73]。
- 远端资产构建链重写：`prepare:remote-assets` = `pnpm --filter @zcode/server-cli stage:remote-assets` → `packages/zcode-server-cli/src/packaging/stageRemoteAssetsCli.ts` → `stageCli.ts --target <target>`（Source Server 远程发布归档）。**`scripts/prepare-prebuilds.mjs` 与 `.sh` 自 U4（3.16.2）起在上游不存在**。
- `electron-builder.config.js` V4 新增：`pruneIncompatiblePlatformPackages`、`HELPER_APP_NAME`（`@zcode/zcode-cua/broker/helperConstants`）、`writeWindowsUpdatePublisher`、sharp 相关校验、macOS 语言包校验；DMG `contents` 去掉了 `.background.tiff` / `.VolumeIcon.icns` 两个条目（dmg-builder@1.2.5 会对 `type:"file"` 条目执行 ditto 而报错，V4 注释记为 2026-10-23 CI 实况）。
- V4 桌面 `package.json` 新增 `prepare:glm`（`scripts/download-glm.mjs`，下载官方 GLM 平台二进制，依赖 `resolveIntranetDepsBaseUrl`）、`prepare:windows-cua-helper`、`prepare:windows-runtime-host`、`prepare:preinstalled-entry-shim`。

### 2.5 发行链（F5）

- **上游开源树里没有 `.github/` 目录**，U0 到 U10 每个版本都没有（`git ls-tree` 逐一核对）。上游 CI 不在仓库里；旁证：[V4 .oxfmtrc.json] 忽略 `.gitlab/**/*.yml`，[OURS scripts/prepare-prebuilds.mjs] 注释提到 `.gitlab/ci/00-workflow.yml`。
- 仓库内与发版有关的只有 `.release-it.mjs`（与本仓相同：`github.release:false`、`gitlab.release:false`、`npm.publish:false`，conventional-changelog 写入 `CHANGELOG.md`）。V4 根目录**没有** `CHANGELOG.md`，版本记录在 README「## 更新」节 [V4 README.md:16-29]。
- V4 新增给 CI 调用的脚本入口（根 `package.json`）：`ci:assert-node`、`ci:verify-electron-builder-mirror`、`ci:ensure-native-search-deps`、`prepare:remote-assets:linux`、`build:sea:prepare`、`test:e2e:*` 系列；新增 `scripts/release-it/release-it-dry-run-wrapper.mjs`、`task-status-printer.mjs`。
- Node / pnpm 要求**两边完全相同**：mise `node = "24.14.0"`、`pnpm = "10.33.2"`，`.nvmrc` = `24`，`engines.node >=24.0.0`，`packageManager pnpm@10.33.2`，`.npmrc` 相同。

### 2.6 许可（F6）

| 项 | V4 | 本仓 |
|---|---|---|
| `LICENSE` | Apache-2.0（202 行） | MIT（21 行，`ZCodium contributors`）+ `LICENSE-APACHE` |
| 根 `package.json#license` | `"Apache-2.0"` | `"MIT"` |
| `NOTICE.md` | 中文 73 行，4 节 | 英文 74 行 + `NOTICE.zh-CN.md` |
| `third-party/SPEC.md` | 74 行（规则与验收，**V4 新增**） | 不存在 |
| `third-party/README.md` | 中文 104 行详版 | 英文简版 |
| `third-party/upstream/` 快照 | 95 | 80 |
| `third-party/native-search/` | 115 | 115 |
| `scripts/licenses.mjs` | 163 行：`classify` 用 `isAllowedLicenseIdentifier` 并处理 `OR` 分支；豁免改为 `PROD_REVIEWED`（包名 + 许可桶 + 理由三元组，桶不符不放行） | 141 行：U0 版 + 本仓两处改动 |
| `scripts/third-party-npm.mjs` | 315 行（U0 起 +189） | 210 行 |
| `THIRD-PARTY-NOTICES.md` | 76,920 行 | 49,026 行 |
| `copied-components.json` 条目 | 20 | 17（与 V4 共同 7；本仓独有 10；V4 独有 13） |

`copied-components.json` 本仓独有的 10 条：`agent-browser skills`、`axiom-zcodium-ssh-hostkey-tofu`、`minimax-code {docx,pdf,pptx,xlsx} skill` ×4、`openviking-client-integration`、`zai-{documents,pdf,spreadsheets}-plugin` ×3。

### 2.7 仓库配置（F7）

| 文件 | V4 相对本仓 | 本仓相对 U0 的改动 |
|---|---|---|
| `package.json` | 版本 `4.0.0`；新增 `imports`（`#libreoffice/*` 等 6 条 preinstalled-tools 别名）、37 个 scripts（`test:e2e:*`、`audit:*`、`test:architecture`、`architecture:adopt`、`docs:stale-phrases:check`、`ci:*`、`build:cua` 等）；`lint` 追加 3 个检查；`prepare` 追加 `pnpm build:cua`；`typecheck` 扩到 `packages/{shared/tsconfig.testing,design-runtime,plugin-api,…}`、`apps/dev-docs`、`desktop/tsconfig.{main,renderer-services,e2e}.json`；`verify:pre-push` 换成 `check-push-worktree → check:e2e-remote-targets → lint → docs:stale-phrases:check → db:schema:check → test:architecture → architecture:check → test:engineering:affected`；`db:schema:*` 改走 `apps/zcode-cli exec tsx`；devDeps 新增 `vitest`、`jsdom`、`yaml`、`zod`、`tar-stream` 等；`patchedDependencies` 新增 5 条 | 版本 `26.5.15`、`license: "MIT"`；新增 scripts `test` / `test:packages` / `test:cli` / `test:build:cli` / `typecheck:cli` / `build:cli` / `check:skill-residue` / `test:scripts` / `db:schema:check` / `db:schema:update`；`verify:pre-push` = `lint → typecheck → architecture:check → check:skill-residue → db:schema:check → build:cli → typecheck:cli → test`；devDeps 多 `lint-staged` |
| `pnpm-workspace.yaml` | 多 `apps/dev-docs` | 无 |
| `mise.toml` | 多 `tasks.dev-remote` | `tasks.dev` 的 env 双写 `YAZCODE_DATA_BASE_DIR` + `ZCODE_DATA_BASE_DIR` |
| `.nvmrc` / `.npmrc` / `.prettierignore` / `tsconfig.base.json` / `.architecture-baseline.json` | 逐字节相同 | 无 |
| `.gitattributes` | 逐项规则：`*.baseline.sql text eol=lf`、`scripts/preinstalled-tools/python/locks/*.txt text eol=lf`、两处 PDF `binary`、`docs/knip/docs/LICENSE -text -whitespace`、`apps/zcode-cli/packages/visualize-plugin/skills/visualize/assets/vendor/** -text`、`apps/zcode-cli/packages/design-plugin/…/design-resources/** -text -whitespace` | 首部 catch-all `* text=auto eol=lf` + 6 条二进制兜底 |
| `.oxfmt`/`.oxlint` | `.oxfmtrc.json` 多 9 条 ignore（`.gitlab/**/*.yml`、`apps/zcode-cli/tests/gb2312.js`、`docs/electron/docs/fiddles/**/*.html`、`packages/zcode-cua/**`、genUiTweakRuntime、visualize assets、design-resources、`docs/knip/docs/LICENSE`、`docs/knip/docs/licenses/**`）；`.oxlintrc.json` `max-lines` 400 → **800**，新增 React hooks 规则、`packages/session-control` 的 `no-restricted-imports` 大段、逐文件 `max-lines` override | U0 原样 + 本仓 ignore（`.oxfmtrc`：`vendor/**`、`.agents/skills/{docx,xlsx,pptx,pdf,docx-redline,xlsx-ops,pdf-ops}/**`、`visualize-plugin/**`；`.oxlintrc`：`vendor/openviking`）；`max-lines` 仍 400 |
| `knip.json` | `ignore` 多 `.claude/**` | 根与 4 个包加 `entry` 列表（`.release-it.mjs`、`electron-builder.config.js`、`src/renderer/*.html` 等） |
| `architecture-policy.yaml` | **2,618 行**（大量 `managed: true` 模块登记，配 `architecture:adopt`） | U0 原样 67 行 |
| `.env.example` | 7 个变量为 `ZCODE_` 前缀 | 改为 `YAZCODE_`（示例值仍指 `cdn-zcode.z.ai`、版本 `3.14.0`） |
| `.env.development` / `.env.production` | 新增 `ZCODE_TEST_BASE_URL`、`ZAI_TEST_OAUTH_ORIGIN`、`ZAI_TEST_BUSINESS_BASE_URL`、`ZCODE_TEST_OAUTH_CLIENT_ID`、`ZCODE_PRODUCTION_BASE_URL`、`ZAI_PRODUCTION_*` | ZCodium 清空为单行注释 |
| `.dockerignore` | 多 `.codex`、`.claude`、`packages/desktop/.e2e-home` | 无 |

workspace 包清单变化（V4 有、本仓无）：`packages/{android,design-runtime,e2e-report,plugin-api,session-control,share-ui,stream-animate,web-share}`、`apps/dev-docs`；CLI 侧新增 `@zcode/{android-emulator-plugin,bundled-skills,design-plugin,image-search-plugin,ios-simulator-plugin,office-runtime,plugin-creator-plugin,presentations-plugin,restore-legacy-sessions-plugin,skill-creator-plugin,telemetry,zcode-guide-plugin,zcode-site-plugin}` 及 `apps/zcode-cli/tools/{prompt-trajectory,provider-regression,typescript}`。包名全部仍是 `@zcode/*`。

`scripts/check-sqlite-schema.ts` 与 `scripts/test/sqlite-schema-contract.test.mjs`：上游**原生存在**——脚本自 U3（3.16.1）起有，契约测试自不晚于 U4（3.16.2）起有；本仓 2026-10-25 `0e1129ac7` 自研同名门禁，2026-11-06 `e7be1312f` 已从上游 #90 回流一次。

### 2.8 内网 / 构建（F8）

见 2.4、2.7。另：`scripts/build-zcode.mjs`、`scripts/mise-run.mjs`、`scripts/zcode-distribution/installer.mjs`、`scripts/intranetDefaults.mjs`、`scripts/build-desktop-agent-bytecode.mjs` 在 V4 与 U0 之间**零改动**；`scripts/prebuilt-binary-extract.mjs` V4 只把 `assertPrebuiltArchiveSha256` 加了 `export`；`scripts/dev-desktop-env.mjs` V4 +53 行（CUA dev env、`resolveDevDesktopWindowsCuaEnv`）；`packages/desktop/scripts/bundle.mjs` V4 +60/−15。

---

## 3. 裁决建议

| # | 特性 | 裁决 | 说明 |
|---|---|---|---|
| 1 | 数据根 `~/.yazcode` + 迁移 + env 锁 | **KEEP** | 上游无迁移、无 env 锁。`data-root.ts` 原样重贴；`paths.ts` 取 V4 为底重贴迁移函数与 env 锁；对 V4 全树 72 个含用户级数据根的源文件补换牌（其中上游新增文件 22 个，见附录 B） |
| 2 | `YAZCODE_` 对外环境变量兼容层 | **KEEP** | `env-names.ts`、`zcodeEndpoint.ts` 的映射、入口归一点全部重贴；V4 新增的入口型读取点逐个补包裹（见第 5 节 R2）。名单是否扩充另列 ASK-7 |
| 3 | 用户可见产品命名（规则内部分） | **KEEP** | 按附录 A 规则脚本化重贴到 V4 全树；i18n 走 key 级三方合并 |
| 4 | 命名残留修正 | **ASK** | 附录 D 的残留不是「重贴」能解决的，需先定规则，见 ASK-2 / 3 / 4 / 5 / 11 |
| 5 | 桌面身份（appId / productName / 图标 / 安装器 / DMG 素材） | **KEEP** | 上游无对应物。`desktop-product-identity.mjs` 上游未改，可干净重贴 |
| 6 | 自动更新指向自家 GitHub Releases、官方强更退役 | **KEEP** | 上游的 ManifestUpdateProvider 与强更依赖官方服务，不等价。实现上 `autoUpdater.ts` 取 V4 为底剔除 provider 后重贴本仓 GitHub provider（吸收 V4 的轮询间隔、签名校验等加固，见 R6）；`forceUpdateGuard.ts` 保留本仓空壳（等价于弃用上游强更） |
| 7 | 远端资产源（GitHub Release 扁平布局） | **ASK** | 上游 3.16.2 起删除 `prepare-prebuilds`，改为 Source Server 目录布局 + 双 CDN。本仓自建链的构建端已无底座，见 ASK-6 |
| 8 | 发行链 CI（`release.yml` / `tests.yml` / `licenses-notices.yml` / `vendor-openviking-check.yml`）+ `CHANGELOG.md` + 版本体系 | **KEEP** | 上游无 CI。`release.yml` 需适配 V4 构建变化（第 5 节 R7） |
| 9 | ZCodium 时代 workflow 与 changelog 渲染 | **ASK** | 见 ASK-9 |
| 10 | 许可声明（`LICENSE` / `LICENSE-APACHE` / `package.json#license`） | **ASK** | 见 ASK-1 |
| 11 | `NOTICE.md` + `NOTICE.zh-CN.md` | **MERGE** | 保留双语结构，内容按 V4 的 NOTICE 重新对齐（V4 新增「上传接口」等行），并修正失真的 Computer Use 行（附录 D-6） |
| 12 | 许可台账生成器与登记源（`licenses.mjs` / `third-party-npm.mjs` / `copied-components.json` / `npm-overrides.json` / `SPEC.md` / `README.md`） | **MERGE** | 取 V4 为底；重贴本仓 `classify` 的 AND 分支修复；`PROD_WEAK_ALLOW` 改写成 V4 的 `PROD_REVIEWED` 三元组；`copied-components.json` 取 V4 20 条 + 本仓独有 7 条（剔除 3 条 `zai-*` 办公插件登记，V4 已原生化） |
| 13 | 许可台账生成物（`inventory.json` / `THIRD-PARTY-NOTICES.md` / `upstream/` 快照） | **TAKE-UPSTREAM** | 不做三方合并；以上项为输入在 Linux CI 重新生成 |
| 14 | 版本号 | **KEEP**（具体号见 ASK-8） | 不能取 V4 的 `4.0.0` |
| 15 | `package.json` scripts（`test*` / `typecheck:cli` / `build:cli` / `check:skill-residue`）与 `verify:pre-push` | **MERGE** | 取 V4 链，把本仓的 `typecheck:cli`、`build:cli`、`test:cli` 追加进去 |
| 16 | `db:schema:check` / `db:schema:update` | **TAKE-UPSTREAM** | 上游原生提供且更新（U3 起） |
| 17 | `pnpm-lock.yaml` / `pnpm-workspace.yaml` | **TAKE-UPSTREAM** | lock 不合并，按 V4 workspace 重解析 |
| 18 | `mise.toml` | **MERGE** | 取 V4（含 `dev-remote`），重贴 env 双写 |
| 19 | `.gitattributes` | **MERGE** | 取 V4 全部条目（schema baseline、python locks、PDF binary、knip docs、visualize vendor、design-resources 的 `-text`），保留本仓首部 catch-all `* text=auto eol=lf` 与二进制兜底并确保它们排在 V4 条目**之前**（后匹配优先，V4 的 `-text` 才能盖过 catch-all）。只取 V4 有风险：V4 只对 schema baseline 与 python locks 强制 LF，本仓 catch-all 修的 `fmt:check` 行尾伪影在 Windows 上可能复现（V4 的台账生成器自身已做 LF 归一，`fmt:check` 未见等价处理） |
| 20 | `.oxfmtrc.json` / `.oxlintrc.json` / `knip.json` | **MERGE** | 取 V4（`max-lines` 800 + override 表），追加本仓的 ignore / entry 条目 |
| 21 | `architecture-policy.yaml` | **TAKE-UPSTREAM** | 取 V4 的 2,618 行；本仓独有模块（openviking 等）需重跑 `architecture:adopt` |
| 22 | `.env.*` | **KEEP** | 保留去官方化的清空 + `YAZCODE_` 前缀 |
| 23 | 内网定制（`packages/shared/src/intranetDefaults.ts` 3 行） | **KEEP** | — |
| 24 | `prebuilt-binary-extract.mjs`（Windows .NET ZipFile） | **KEEP** | 上游未修此问题（V4 只加了一个 `export`） |
| 25 | `build-zcode.mjs` / `mise-run.mjs` / `installer.mjs` | **KEEP** | V4 对这三个文件零改动，可干净重贴 |
| 26 | 宿主注入面剥离三件套 | **KEEP** | V4 无等价物 |
| 27 | `dev-desktop-env.mjs` / `bundle.mjs` / `build-desktop-agent-cli.mjs` | **MERGE** | 两边都改了同一段落 |
| 28 | `scripts/prepare-prebuilds.sh` | **DROP** | ZCodium 时代遗留的旧 shell 版，本仓 2026-10-02 后未动，上游已删；`prepare-prebuilds.mjs` 取代了它 |

---

## 4. 文件级清单

TSV 三段：4.1 冲突文件、4.2 OURS_ONLY 文件、4.3 其余按目录归类。「他组」= 冲突块主归属不在 G1，此处只判换牌 / 身份行，其本体按该组裁决。

### 4.1 冲突文件（75）

四列：`path → 标记 → verdict → 说明`。标记 `[C]` 表示该文件在三方合并模拟里有冲突块（本小节全部如此，保留该列是为了与机器可读的 TSV 对齐）。说明里写的块数，未注明者为 TSV `conflictHunks` 口径（模拟冲突块数），括号里的「真实」为 `real-v2.json` 口径（需人判的冲突块数）。

```
path	标记	verdict	说明
.gitignore	[C]	MERGE	本仓加 .zcodeignore 说明段；上游加 packages/desktop/build/generated/
.oxfmtrc.json	[C]	MERGE	取 V4 ignore 清单，追加本仓 vendor/** 与 7 个技能目录
.oxlintrc.json	[C]	MERGE	取 V4（max-lines 800 + override 表），追加 vendor/openviking
AGENTS.md	[C]	MERGE	命令表取 V4（verify:pre-push 描述、新增命令），本仓 verify 链描述随最终链改写
package.json	[C]	MERGE	版本保留 26.y.z、license 见 ASK-1；scripts 按 #15/#16；devDeps 取 V4 + lint-staged
pnpm-lock.yaml	[C]	TAKE-UPSTREAM	28 块冲突，不合并，按最终 package.json 重解析
apps/zcode-cli/packages/adapters/src/commands/roots.ts	[C]	KEEP	冲突块全部属多目录项目（上游已原生提供 additionalDirectories）；本组仅换牌行
apps/zcode-cli/packages/adapters/src/context/index.ts	[C]	KEEP	冲突块属多目录项目；换牌行 = ~/.yazcode/AGENTS.md（:269 对应行），须与 V4 新增的 services getAgentUserInstructionsFilePath 同步
apps/zcode-cli/packages/adapters/src/plugins/mcp.ts	[C]	KEEP	冲突在 import 行（上游 readFileSync→readFile）；本仓 readExternalEnvVar import 重贴
apps/zcode-cli/packages/adapters/src/skills/index.ts	[C]	他组	冲突属多目录项目；无换牌语义
apps/zcode-cli/packages/adapters/src/skills/roots.ts	[C]	KEEP	同 commands/roots.ts
apps/zcode-cli/packages/bootstrap/src/app/create-app.ts	[C]	他组	冲突属多目录项目 / gen-ui / OpenViking；换牌行 KEEP
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/server-operations.ts	[C]	他组	冲突属记忆提供方三态 / 多目录项目
apps/zcode-cli/packages/node-repl-host/scripts/build.mjs	[C]	他组	CUA（@trycua/cua-driver external）对上游 sharp external；归 CUA 组
config/provider/zcode-builtin.json	[C]	他组	Provider 配置（移除套餐体系 446 行 + oxfmt 归一）；归 Provider 组
NOTICE.md	[C]	MERGE	双语结构保留，内容按 V4 对齐并修 Computer Use 行
packages/desktop/electron-builder.config.js	[C]	MERGE	身份 / publish / 协议段保留本仓；DMG contents 采纳 V4「不列举隐藏文件」修复并保留本仓背景与两个 txt；其余取 V4（prune、sharp、语言包校验）
packages/desktop/package.json	[C]	MERGE	description/author 保留本仓；scripts 取 V4 + prepare:remote-assets（视 ASK-6）
packages/desktop/src/host/remotePromptAttachments.ts	[C]	KEEP	纯换牌行，模拟合并干净
packages/desktop/src/main/about.ts	[C]	MERGE	ABOUT_WINDOW_HEIGHT 本仓 360 / V4 312 + V4 新增注释；身份文案保留本仓
packages/desktop/src/main/autoUpdater.ts	[C]	MERGE	18 块（真实 16）；取 V4 为底，剔除 ManifestUpdateProvider 与官方 endpoint，重贴 GitHub provider
packages/desktop/src/main/desktopChromiumHardwareAccelerationBootstrap.ts	[C]	KEEP	纯换牌行，干净
packages/desktop/src/main/desktopCommandHandlers.ts	[C]	MERGE	产品名保留 yazcode；上游把占位符改成 zcode.z.ai，需按去官方化口径定
packages/desktop/src/main/desktopDataBaseDirBootstrap.ts	[C]	MERGE	本仓迁移 + env 锁，V4 删除 ZCODE_CREDENTIALS_FILE，两者都保留
packages/desktop/src/main/desktopDeviceMid.ts	[C]	KEEP	换牌 + 去遥测，干净
packages/desktop/src/main/desktopRuntimeEnv.ts	[C]	MERGE	YAZCODE_DATA_BASE_DIR 双写保留；V4 新增 ZCODE_BUILD_COMMIT_ID_ENV
packages/desktop/src/main/forceUpdateGuard.ts	[C]	KEEP	保留本仓空壳，弃用 V4 强更
packages/desktop/src/main/index.ts	[C]	他组	23 块（真实 9）；迁移调用挂接点从本仓 :1774 移到 V4 :2361 对应位置
packages/desktop/src/main/remoteCdn.ts	[C]	ASK	随 ASK-6；V4 已改为双 CDN + 构建期注入列表
packages/desktop/src/preload/index.ts	[C]	他组	去遥测 / 用户脚本；模拟合并干净
packages/desktop/tsup.config.ts	[C]	MERGE	__YAZCODE_REMOTE_ASSET_CDN_BASE_URL__ 对 V4 __ZCODE_REMOTE_CDN_RELEASE_ROOTS__，随 ASK-6
packages/desktop/vite.config.ts	[C]	MERGE	保留 YAZCODE_BASE_URL 优先；V4 新增 PRODUCTION/TEST_BASE_URL 回退（随 .env 口径）
packages/server/src/entry-http.ts	[C]	MERGE	V4 改用 createServerHostServices（返回结构变了），迁移调用重贴到新调用前
packages/server/src/http.ts	[C]	KEEP	换牌行，干净
packages/server/src/stdioServices.ts	[C]	MERGE	V4 新增 getCredentialsFilePath / createServerCredentialCipher，与本仓迁移调用并存
packages/services/src/node.ts	[C]	他组	17 块（真实 11）；本组只需保留 migrateLegacyZCodeDataRoot / isDataBaseDirEnvOverrideActive 的 re-export（:62-63）
packages/services/src/oauth/oauthService.ts	[C]	他组	官方服务开关短路；归去官方化组
packages/services/src/paths.ts	[C]	MERGE	取 V4 为底，重贴迁移函数、env 锁、惰性 defaultDataBaseDir；V4 新增的 .zcode 路径函数同步换牌
packages/services/src/plugin-sync/pluginSyncService.ts	[C]	KEEP	换牌行，干净
packages/services/src/plugins/pluginManagementService.ts	[C]	他组	官方市场开关过滤；归去官方化组
packages/services/src/setting/settingService.ts	[C]	他组	官方服务开关恢复 + 日志脱敏；换牌行 KEEP
packages/services/src/skill-sync/skillSyncService.ts	[C]	KEEP	换牌行，干净
packages/services/src/zcode-agent/zcodeAgentService.ts	[C]	他组	16 块（真实 13）；多目录项目 / 记忆提供方
packages/services/src/zcode-agent/zcodeTaskServiceAdapter.ts	[C]	他组	多目录项目
packages/shared/src/channels.ts	[C]	他组	OpenViking / Project channel
packages/shared/src/index.ts	[C]	MERGE	保留 export * from data-root / env-names / officialPlatformPolicy；其余取 V4
packages/shared/src/platform.ts	[C]	他组	用户脚本；换牌行 KEEP
packages/shared/src/plugin-marketplaces.ts	[C]	他组	默认启用插件集合（computer-use），归 CUA 组
packages/shared/src/runtimeEnv.ts	[C]	他组	CUA + 去遥测；模拟合并干净
packages/shared/src/zcode-protocol/index.ts	[C]	他组	记忆提供方 / 多目录项目
packages/shared/src/zcodeEndpoint.ts	[C]	MERGE	YAZCODE_/ZCODIUM_ 映射保留，合入 V4 对该函数的改动
packages/ui/src/App.tsx	[C]	他组	去遥测，模拟合并干净
packages/ui/src/DesktopTopOverlay.tsx	[C]	他组	RTL / 布局重构；alt="yazcode" 保留
packages/ui/src/i18n/locales/en-US.ts	[C]	MERGE	25 块（真实 17）；key 级脚本合并（仅 11 键人工）
packages/ui/src/i18n/locales/zh-CN.ts	[C]	MERGE	25 块（真实 17）；key 级脚本合并（仅 11 键人工）
packages/ui/src/lib/helpMenuActions.ts	[C]	他组	反馈入口改指 YAZCODE_ISSUES_URL（随 ASK-2）
packages/ui/src/onboarding/OccupationOnboarding.tsx	[C]	他组	官方引导移除 / RTL
packages/ui/src/onboarding/useOnboardingTrigger.ts	[C]	他组	官方引导移除（本仓固定返回不引导）
packages/ui/src/quickpick/quickPickCommands.ts	[C]	他组	购买入口移除，干净
packages/ui/src/settings/model-provider-section/StatusCards.tsx	[C]	他组	浏览器 OAuth 登录入口
packages/ui/src/v4/ConversationShareReadonlyTimeline.tsx	[C]	KEEP	上游改为 i18n key，文案随 i18n 换牌
packages/ui/src/WorkspaceHelpMenuButton.tsx	[C]	他组	帮助菜单去官方化
packages/ui/src/WorkspaceSidebarFooter.tsx	[C]	他组	账户 / 升级入口移除、fa-IR、版本号显示
packages/web/src/main.tsx	[C]	KEEP	document.title 保留 yazcode；其余取 V4
packages/zcode-server-cli/src/runtime/paths.ts	[C]	MERGE	.yazcode/server + readExternalEnvVar 保留；V4 加了 export
packages/zcode-server-cli/src/server-core/core.ts	[C]	MERGE	迁移调用重贴到 createServerHostServices 之前
README.md	[C]	KEEP	本仓重写版为底，补 V4 新增章节的要点
scripts/build-desktop-agent-cli.mjs	[C]	MERGE	宿主注入剥离保留；V4 新增 cuaPluginRuntimeStagingEnv
scripts/dev-desktop-env.mjs	[C]	MERGE	本仓 env 剥离 + YAZCODE_；V4 CUA dev env + pnpmCommand
scripts/licenses.mjs	[C]	MERGE	见 #12
third-party/copied-components.json	[C]	MERGE	见 #12
third-party/inventory.json	[C]	TAKE-UPSTREAM	71 块（真实 57），重生成
third-party/npm-overrides.json	[C]	TAKE-UPSTREAM	重生成
third-party/README.md	[C]	TAKE-UPSTREAM	取 V4 中文详版；其中 ZCode.app 路径换牌
THIRD-PARTY-NOTICES.md	[C]	TAKE-UPSTREAM	35 块（真实 15），重生成
```

### 4.2 OURS_ONLY 文件（63）与上游已删的旧脚本（1）

```
path	verdict	说明
.github/changelog-zh.json	ASK	随 ASK-9；release.yml:178 仍依赖
.github/workflows/assistant-review.yml	ASK	随 ASK-9（建议 DROP）
.github/workflows/assistant.yml	ASK	随 ASK-9（建议 DROP）
.github/workflows/audit-pr-closed.yml	ASK	随 ASK-9（建议 DROP）
.github/workflows/upstream-audit.yml	ASK	随 ASK-9（建议 DROP）；硬编码向 ZCodium-project 写 issue
.github/workflows/licenses-notices.yml	KEEP	台账门禁 CI
.github/workflows/release.yml	KEEP	发版流水线；input 描述仍是 1.0.0-audit 时代文案，需同步 26.y.z
.github/workflows/tests.yml	KEEP	测试门禁 CI
.github/workflows/vendor-openviking-check.yml	KEEP	OpenViking 漂移检测（归 OpenViking 组）
CHANGELOG.md	KEEP	本仓独有
docs/README.md	KEEP	仓库导航（本仓独有）
docs/specs/p0-user-facing-naming.md	KEEP	需补「刻意保留」清单与残留处置结果
docs/specs/p1a-external-env-renames.md	KEEP	需按 ASK-7 更新名单；并订正「读取端 / 写入端」描述与实现的偏差
docs/specs/zcodium-data-root.md	KEEP	文件名仍是 zcodium-data-root；行为规则需覆盖 V4 新增数据根权威
docs/specs/release-acceptance-order.md	KEEP	发版顺序 spec
docs/specs/dev-data-dir-isolation.md	KEEP	随 F1
scripts/publish-remote-assets.mjs	ASK	随 ASK-6
scripts/render-release-changelog.mjs	ASK	随 ASK-9
scripts/prepare-prebuilds.sh	DROP	见 #28（cls = UPSTREAM_BLOB_REMOVED_UPSTREAM，非 OURS_ONLY）
packages/desktop/tests/render-release-changelog.test.mjs	ASK	随 ASK-9
LICENSE-APACHE	ASK	随 ASK-1
NOTICE.zh-CN.md	MERGE	见 #11
third-party/upstream/c0779290c1d4783169aa3dbfb55feb505e563ef8a004bbf55298ceffcfbda8d9.txt	KEEP	本仓 @trycua 许可快照（随 PROD_REVIEWED 登记）
third-party/upstream/d1cc4c0ada218e8a336dc8c3d8bb7d5b1c8dedfa31f5b25c9ea1759d21b8b62d.txt	KEEP	本仓 @ubjs 许可快照（同上）
packages/desktop/build/dmg/Unblock.txt	KEEP	未签名安装说明（ZCodium 起有，yazcode 换牌）
packages/desktop/specs/github-updates.md	KEEP	内容过时：写的是 generic provider，实现已是 github provider，需订正
packages/desktop/specs/macos-dmg-installation.md	KEEP	DMG 契约（随 electron-builder MERGE）
packages/desktop/specs/no-official-platform.md	他组	去官方化 spec
packages/desktop/specs/no-official-platform-report.md	他组	去官方化报告
packages/desktop/specs/remote-assets-github-release.md	ASK	随 ASK-6
packages/desktop/tests/fixtures/official-service-switches-probe.mjs	他组	去官方化
packages/desktop/tests/no-official-platform.test.mjs	他组	去官方化
packages/desktop/tests/official-service-switches.test.mjs	他组	去官方化（2026-10-02 后未动）
packages/desktop/tests/remote-assets-github-release.test.mjs	ASK	随 ASK-6（2026-10-02 后未动）
packages/services/specs/official-service-switches.md	他组	去官方化 spec
packages/shared/src/data-root.ts	KEEP	F1 核心常量
packages/shared/src/env-names.ts	KEEP	F2 核心
packages/shared/src/officialPlatformPolicy.ts	他组	去官方化；其中 YAZCODE_ISSUES_URL 见 ASK-2
packages/shared/test/env-names.test.ts	KEEP	F2 测试
packages/services/test/dataBaseDirEnvLock.test.ts	KEEP	F1 env 锁测试
packages/services/test/dataRootMigration.test.ts	KEEP	F1 迁移测试
packages/services/src/openviking/hookCommands.ts	他组	OpenViking；内含数据根路径，按 F1 规则
packages/services/src/openviking/openvikingService.ts	他组	OpenViking
packages/services/test/openvikingService.test.ts	他组	OpenViking
scripts/check-vendor-openviking.mjs	他组	OpenViking
scripts/test/check-vendor-openviking.test.mjs	他组	OpenViking
scripts/test/ov-transcript-path.test.mjs	他组	OpenViking
vendor/openviking/README.md	他组	OpenViking
vendor/openviking/zcode/hosts/zcode/host.mjs	他组	OpenViking；目录名 zcode 为 vendored 上游结构，不换牌
packages/shared/src/bots/bridge.ts	他组	AstrBot 桥接
packages/ui/src/BotsDialog/AstrBotSettingsCard.tsx	他组	AstrBot
packages/services/src/bots/providers/astrbotProvider.ts	他组	AstrBot
docs/specs/browser-cookies-tool.md	他组	浏览器 cookies 工具
docs/specs/flatten-provider-zones.md	他组	Provider
docs/specs/iab-userscripts.md	他组	用户脚本
docs/specs/memory-provider-selection.md	他组	OpenViking
docs/specs/sqlite-schema-contract.md	他组	门禁；上游已原生提供同名门禁，spec 需对齐 V4
docs/specs/test-gate-integration.md	他组	门禁
docs/reports/vision-fallback-report.md	他组	视觉回退
docs/upstream-port-tasks-20261026.md	他组	上游引入评估
packages/ui/src/i18n/locales/fa.ts	ASK	随 ASK-10（CLI 侧 apps/zcode-cli/packages/i18n/src/locales/fa.ts 同属，不在本清单内）
public/logo/open-audit.svg	KEEP	品牌资产（ZCodium 起有）
README_EN.md	KEEP	英文 README
scripts/cua-driver-runtime-assets.mjs	他组	CUA
```

### 4.3 其余（LOCAL_DELTA 且 `conflictHunks=0`，共 109 个，按目录归类）

| 范围 | 文件数 | verdict | 说明 |
|---|---|---|---|
| `packages/desktop/**`：`build/installer.nsh`、`scripts/{desktop-product-identity,dev}.mjs`、`src/main/{aboutWindow,cuaAccessibilitySettings,desktopFinderOpenFolderWorkflow,desktopLinuxDeepLinkRegistration,desktopOAuthDeepLink,desktopWindowsOpenFolderContextMenu,exportLogs,forceUpdatePrompt,logger,windowsCuaOperationIndicatorContent}.ts`、`src/main/mcpUserDirectory/{index,types}.ts`、`src/renderer/{cua-permission-panel.html,cuaPermissionPanelMessages.ts,index.html}`、`src/renderer/src/remoteWorkspaceSessionServices.ts` | 19 | KEEP | 桌面壳身份 / 换牌。`desktop-product-identity.mjs` V4 未改，可整文件重贴；其中 bundle id / AUMID 残留见 ASK-4 |
| `public/logo/icons/*`（11 个）、`public/icon_512@2x.png` | 12 | KEEP | ZCodium 时代替换的透明图标，2026-10-02 后未动 |
| `apps/zcode-cli/packages/**`：`adapters/src/{auth/shared-credentials,config/config-factory,config/file-config.adapter,device/cli-device-mid,exec/execution-utils,logging/index,mcp/network,model/runner-debug,skills/scan,storage/session-store/paths,storage/workspace-hook-trust-store,workflow/index}.ts`、`bootstrap/src/{app/script-workflow-tool-port,app/script-workflow-utils,builtin-prompt-command}.ts`、`cli/{package.json,src/clipboard-image,src/env,src/main,src/process-name,src/provider-runtime-env,src/sea-runtime-tools}.ts`、`contracts/src/{config/index,tools/saved-workflow}.ts`、`core/src/tool/handlers/saved-workflows/store.ts`、`debug/server/sources.ts`、`scripts/shadow-replay.mjs` | 27 | KEEP | bin / 命令名 / 环境变量 / 数据根换牌；`cli/src/env.ts:140-141` 的 beta 存储目录残留见 ASK-5 |
| `packages/services/src/{commands/commandsService,device/deviceMid,hooks/hooksService,mcp-sync/mcpSyncService,runtime-tools/providerRuntimeResolver,session/automationRepo,session/claude-native/claudeNativeSessionImportRepo,session/claude-native/persistImportedClaudeTask,session/zcodeTaskService,settings-sync/settingsSyncService,skills/skillsService,storage/adapters/rootsResolver,subagents/subagentStorage,subagents/subagentsService,zcode-agent/modelTrajectory,zcode-agent/modelTrajectoryFileTail,zcode-agent/zcodeAgentProcessManager,zcode-agent/zcodeAgentWorkflowParams,conversation-share/conversationShareService}.ts` | 19 | KEEP | 纯换牌行（每文件 1–4 行）；`deviceMid.ts` V4 已不存在，随其特性组 |
| `packages/services/src/oauth/providers/{bigmodelProviderConfig,configUtils,zaiProviderConfig}.ts` | 3 | KEEP | OAuth `redirectUri` = `yazcode://oauth/callback` |
| `packages/shared/src/{desktopMenu,helpAppConfig,intranetDefaults,onboardingRecord,process-names,remoteResourcePackages,skill-scan-policy,skills-types}.ts` | 8 | KEEP | 换牌 + fa-IR 菜单；`helpAppConfig.ts` 的链接随 ASK-2 |
| `scripts/{build-zcode,mise-run,prebuilt-binary-extract}.mjs`、`scripts/zcode-distribution/installer.mjs` | 4 | KEEP | 上游零改动或仅加 export |
| `scripts/prepare-prebuilds.mjs` | 1 | ASK | 随 ASK-6 |
| `scripts/prepare-prebuilds.sh` | 1 | DROP | 见 #28 |
| `packages/server/src/remote/{deploy,remoteAssetCache}.ts` | 2 | ASK | 组件 id `glm → agent-runtime`；随 ASK-6。`deploy.ts` 用到的 `REMOTE_BASE` 见附录 D-10 / ASK-11 |
| `packages/zcode-server-cli/src/cli.ts` | 1 | KEEP | 换牌 |
| 根：`mise.toml` | 1 | MERGE | 见 #18 |
| 根：`.env.example` | 1 | KEEP | 见 #22；示例值过时（ASK-7） |
| 根：`.gitattributes` | 1 | MERGE | 见 #19 |
| 根：`LICENSE`、`config/default.json` | 2 | ASK | 见 ASK-1、ASK-2 |
| 根：`DESIGN.md` | 1 | 他组 | 文案改动 |
| `packages/client/src/globals.d.ts`、`packages/web/index.html`、`packages/ui/src/{components/ui/ZCodeAboutLogo,onboarding/OnboardingWelcomeView,root/RootStartupLoading,WorkspaceSidebar/WorkspaceSidebarCollapsedRail}.tsx/ts` | 6 | 他组 | 用户脚本 / 品牌 logo / RTL / 引导移除；换牌行 KEEP |

合计 109。另有 3 个**不在** G1 清单内（本仓相对上游零改动，所以没被粗筛到）但重贴时必须处理的文件：`packages/shared/src/zcode-agent-runtime.ts`（`nativeConfigDir`，R1 第 5 点，KEEP 现文件并改该常量）、`packages/ui/src/lib/skillSourceFilter.ts`（D-11，同上）、`packages/server/src/remote/deployShared.ts` 及同目录 `connect.ts`、`zcodeAgentBundleWrapper.ts`（D-10，随 ASK-11）。

还有 8 个仓库配置文件**不在** G1 关键词清单内但属于本组核对范围：`.env.development`、`.env.production`（KEEP，见 #22）、`.dockerignore` / `.nvmrc` / `.npmrc`（TAKE-UPSTREAM，本仓无改动）、`pnpm-workspace.yaml`（#17）、`knip.json`（#20）、`architecture-policy.yaml`（#21）。

---

## 5. 重贴 / 合并的结构风险

### R1 数据根：V4 新增了多处路径权威，全部写死 `.zcode`

1. `paths.ts` 的 `getAgentUserInstructionsFilePath()` 与 CLI adapter `context/index.ts:269` 是一对镜像，注释明文要求一致。重贴时两处必须同时改成 `ZCODE_DATA_ROOT_DIR_NAME`：只重贴 CLI 侧的换牌而漏掉 V4 新增的 services 侧函数，就会变成 App 写 `~/.zcode/AGENTS.md`、Agent 读 `~/.yazcode/AGENTS.md`。
2. `paths.ts` 的 `getProviderWorkspaceConfigDir()`：`ZCODE_AGENT_RUNTIME.nativeConfigDir` 优先，回落 `.zcode/cli`。本仓 CLI 的全局配置目录已是 `~/.yazcode/cli`，这个回落分支必须换牌。
3. `packages/shared/src/managed-worktree/layout.ts:7`：受管 worktree 根 `<dataBaseDir>/.zcode/worktrees`（V4 新增，本仓当前无此功能）。换牌后它落在 `~/.yazcode/worktrees`。本仓迁移函数会把 legacy 根里除 sqlite 外的一切**复制**到新根——在装有官方 ZCode 4.0 的机器上，官方的 `~/.zcode/worktrees/`（内含完整 Git 工作树）会被整体复制一份到 `~/.yazcode`，体积可能很大，且复制出的工作树里 `.git` 指针仍指向旧路径（**推断**，未验证）。迁移的复制排除项是否要加 `worktrees/`，需在引入该功能时一并决定。
4. Source Server 远端布局 `~/.zcode/server`。本仓 spec 已把它列为已知风险（远端旧 agent 位于 `~/.zcode/server`，新版会在 `~/.yazcode/server` 重新布局）[OURS docs/specs/zcodium-data-root.md:44-45]。V4 的 `packages/server/src/source-server/*` 把这些路径写成 shell 字符串常量，换牌时注意 `sourceServerProbe.ts` 与 `transportAdapter.ts` 两处必须一致。

另：本仓迁移函数复制时只排除 `*.sqlite(-wal|-shm)`。V4 在数据根下新增了 `worktrees/`、`telemetry-state.json`、`data-sync`、`document-imports` 等条目；从**官方 ZCode 4.0** 的 `~/.zcode` 迁移过来时，这些 V4 形态的文件会被原样复制进 `~/.yazcode`，其内容是否与 yazcode 兼容未评估（推断）。

5. **常量型与「匹配型」的路径，不是字面量替换能覆盖的**（已确认，重贴时会踩到）：
   - [V4 与 OURS packages/shared/src/zcode-agent-runtime.ts:32] `ZCODE_AGENT_RUNTIME.nativeConfigDir: ".zcode/cli"`，两边都没换牌。本仓当前无消费者；V4 新增的 `getProviderWorkspaceConfigDir()`（[V4 paths.ts:261-265]）直接读它，拼出 `{dataBaseDir}/.zcode/cli`。而本仓 CLI 实际配置目录是 `~/.yazcode/cli`（[OURS apps/zcode-cli/packages/adapters/src/config/file-config.adapter.ts:62] `DEFAULT_BASE_DIR = "~/.yazcode/cli"`）。**只换牌 `paths.ts` 的回落分支不够，这个常量必须一起改**，否则 provider 配置目录与 CLI 配置目录分叉。
   - 路径子串匹配 / SQL GLOB：V4 的 `packages/services/src/project-storage/{default-workspace/migration.ts:12, migrate-projects.ts:149}` 用 `GLOB '*/.zcode/workspace/default'` 识别对话默认工作目录；`packages/desktop/src/main/exportLogs.ts:1061,1448-1463` 用 `.zcode/cli/…` 作归档内前缀。这类逻辑不含 `~` 或 `homedir()` 语境，批量替换扫不到，改错后不报错、只是静默匹配不到。本仓已有同类漏网（附录 D-11）。

### R2 环境变量：V4 新增的入口型读取点绕过本仓兼容层

本仓兼容靠入口归一（见 F2）。V4 新增了三类入口：

- `packages/zcode-server-cli/src/runtime/updateHandoff.ts:45`：**写入端**，给子进程 env 写 `ZCODE_DATA_BASE_DIR: layout.dataBaseDir`。而 V4 的 `getDefaultServerDataRoot()` 直读 `process.env.ZCODE_DATA_BASE_DIR`（本仓版本已包 `readExternalEnvVar`）。只设 `YAZCODE_DATA_BASE_DIR` 时这条链路的行为需确认。
- `apps/zcode-cli/packages/bootstrap/src/provider-endpoint-routing-source-headers.ts:15`：`ZCODE_DATA_BASE_DIR_ENV_KEY`。
- `packages/services/src/git/managed-worktree/gitWorktreeRepo.ts:146`、`packages/shared/src/managed-worktree/trust-identity.ts:20`：注释声明「ZCODE_DATA_BASE_DIR 优先，否则 homedir」，实现是否经本仓 `getDataBaseDir()` 需逐个核。

`desktopDataBaseDirBootstrap.ts` 两边在同一位置加了不同内容（本仓迁移 + env 锁，V4 `delete process.env[ZCODE_CREDENTIALS_FILE_ENV]`），是本组已确认的一处「同函数两边都插语句」的挂接点（其它文件是否还有同类挂接点未穷尽核对）。

### R3 服务装配函数签名变了，迁移调用的挂接点要跟着搬

- `packages/server/src/entry-http.ts`：`createLocalServices(...)` → `createServerHostServices(...)`，返回值从 services 变为 `{ services, workspaceIdentityMapper, migrationFailedPathCount }`。
- `packages/zcode-server-cli/src/server-core/core.ts`：同上，并新增凭据 cipher provider 逻辑。
- `packages/desktop/src/main/index.ts`：`setDataBaseDir(bootstrapSettings.dataBaseDir)` 从本仓 `:1774` 附近移到 V4 `:2361` 附近；本仓在其后紧跟的第二次 `migrateLegacyZCodeDataRoot()` 调用需随之移动。
- `packages/services/src/node.ts`：本仓对 `migrateLegacyZCodeDataRoot` / `isDataBaseDirEnvOverrideActive` 的 re-export（`:62-63`）要保留在 V4 版文件里。

### R4 V4 的 `getDataBaseDir()` 优先级与 `defaultDataBaseDir` 形态

V4 `paths.ts:16` 的 `defaultDataBaseDir` 是模块级 const（顶层调用 `homedir()`）。本仓 2026-10-09 的修复把它改成惰性求值，原因是 renderer 打包图会拉入 `paths.ts`，renderer 里 `node:os` 是空壳，顶层调用会 TypeError 导致启动页卡死（26.0.0 事故）[OURS paths.ts:19-31]。重贴时这个惰性化必须保留，否则同一事故复现。

### R5 产品名：i18n 是「同一行两边都改」的真冲突，但可 key 级脚本化

en-US / zh-CN 各 25 个冲突块里，多数是「上游改了该 key 的文案（仍含 ZCode）」与「本仓把该行产品名换成 yazcode」相邻或同行。按 key 做三方比对后，真正两边都改且结果不同的只有 11 个键（见 F3）。处理规则见 5.D。

V4 新增 3 个 locale（ja-JP / ko-KR / ru-RU），每个都要做一遍产品名换牌：独立 `ZCode` 词分别 132 / 60 / 132 行。本仓的 fa-IR 不在 V4 locale 集合里，且 V4 把 `Locale` 改成了由 `SUPPORTED_LOCALES` 派生的类型，本仓的 fa-IR locale 文件与 `desktopMenu.ts` 的 fa-IR 段需要重新接入（归 i18n 组，见 ASK-10）。

### R6 自动更新：V4 的 provider 与本仓不等价，不能简单取舍

`autoUpdater.ts` 本组最大冲突文件（16 块真实冲突）。V4 版多出：Windows Authenticode 签名校验（`verifyWindowsAuthenticodeSignature`）、Linux sudo 探测、更短的轮询间隔（可见时 2 分钟 / 常态 15 分钟，本仓 60 分钟）、stable / preview 通道状态机与下载取消状态；本仓版多出：GitHub provider、惰性 `autoUpdater` getter（dev 下 `app.getVersion()` 为 `0.0` 导致启动期异常的修复）。以本仓版为底会丢 V4 加固，以 V4 为底则要剔除 `ManifestUpdateProvider`、`DEFAULT_ZCODE_ENDPOINT_ORIGIN` / `TEST_ZCODE_ENDPOINT_ORIGIN` 相关分支——`getElectronReleasePlatform` 等 V4 新函数定义在 `manifestUpdateProvider.ts` 里，剔除 provider 时要一并处理其被引用的导出。

### R7 发行链：`release.yml` 依赖的构建入口在 V4 有变化

- `pnpm bundle:desktop`、`pnpm build:zcode`、`pnpm typecheck:cli`、`pnpm prepare:remote-assets` 四个入口：`build:zcode` 对应脚本 V4 零改动；`bundle.mjs` 两边都改；`prepare:remote-assets` 在 V4 指向 `@zcode/server-cli stage:remote-assets`（布局不同，见 ASK-6）。
- `Build project references` 步骤用的是 `pnpm typecheck`，V4 的 `typecheck` 范围扩大且包含 `packages/shared/tsconfig.testing.json`、`apps/dev-docs` 等，干净 CI 上是否可过未验证。
- V4 `prepare` 钩子多了 `pnpm build:cua`；`lint` 多了 3 个检查；本仓 `release.yml` 未调用 `lint`，但 `tests.yml` 的门禁链需对齐 V4 的 `verify:pre-push`。
- V4 桌面包引入预装工具（`scripts/preinstalled-tools/{libreoffice,python,qpdf,pandoc,poppler}`，根 `package.json#imports`）与 `prepare:glm`（官方 GLM 二进制）。本仓已把 GLM 替换为 `agent-runtime` 远端资产并去智谱；V4 的 `prepare:glm` 是否进入本仓的 bundle 流程需确认。
- checksums 回归保护匹配 `yazcode-*.tar.gz` / `.dmg` / `.zip` / `.exe` / `.AppImage`（`release.yml:507-513`）。本仓已移除 mac x64 构建，`.zip` 来自 mac arm64 job，规则仍成立。
- `release.yml` 的 `version` input 描述与预发布分支仍是 `1.0.0-audit.<日期>` 文案（`:7,11,57-86`），与 26.y.z 体系不符；正则 `^[0-9]+\.[0-9]+\.[0-9]+$` 对 `26.5.15` 仍匹配，功能不受影响。

### R8 远端资产：构建脚本底座已被上游删除

`scripts/prepare-prebuilds.mjs` 在上游自 U4（3.16.2）起不存在，本仓版是其上的 49 行改动；`publish-remote-assets.mjs` 依赖它的 `mock-cdn` 目录式产物。V4 的替代链产出 Source Server 远程发布归档，目录布局与客户端解析（`remoteCdn.ts` 返回 `<root>/<version>` 列表）都不同。本仓 `remoteCdn.ts` 的 `bundledBaseUrl` 是完整 URL（不含版本段），V4 的 `releaseRoot` 是根（客户端拼 `/<version>`）。两者契约不同，不能只替换 define 名。

### R9 许可台账是生成物，三方合并必然产生噪声冲突

`inventory.json`（TSV 71 块 / 真实 57）、`THIRD-PARTY-NOTICES.md`（TSV 35 块 / 真实 15）、`npm-overrides.json`（TSV 2 块）的冲突全部来自「两边各自按自己的依赖图重生成」。这些文件不应进入逐块合并；正确做法是定稿登记源后重跑 `node scripts/licenses.mjs notices`。本仓台账历次都是「Linux CI 产物入库」（提交信息 `chore(licenses): 入库 Linux CI 重生成的许可台账`），本机 macOS 重跑结果是否一致未知。

本仓 `licenses.mjs` 的 AND 分支修复 V4 没有：V4 `classify()` 对 `MIT AND MPL-2.0` 在 `and.every(isAllowedLicenseIdentifier)` 不成立时取 `t = or[0] || and[0]` = `"MIT"`，落到 `green`（已确认代码路径；实际依赖树里是否有这种串未逐一核对）。本仓 2026-10-06 的修复正是为了让 `@trycua/cua-driver-*`（`MIT AND MPL-2.0`）能被逐包豁免接住。

### R10 版本号 26.x 与 V4 的版本比较点

V4 有按版本号判断的地方：`packages/shared/src/extension-host/manifest.ts:176-192`（`engines.zcode` 范围：`^x.y.z` 只比下界，精确版本要求相等）、Source Server 的 `minCompatibleVersion` [V4 packages/desktop/src/host/sourceServerConnectionManager.ts:1314,1352,1487]、`apps/zcode-cli/packages/adapters/src/plugins/version-compare.ts`。`26.x` 恒大于 `4.0.0`，对「不低于」类判断全部为真。是否有「高于某版本则跳过迁移」的判断，本次未穷尽（推断：风险低，但 Source Server 版本兼容需在联调时验证）。

### R11 `architecture-policy.yaml` 与 `knip.json` 的基准整体更换

V4 的 `architecture-policy.yaml` 从 67 行变 2,618 行，`knip.json` 的 `ignore` 多了 `.claude/**`。本仓独有模块（openviking、userscripts、project 相关、bots bridge）在 V4 的 policy 里没有登记，取 V4 后需重跑 `architecture:adopt`，否则 `architecture:check` 的结果不可比。

### R12 `.gitattributes`：本仓 catch-all 与 V4 的字节保真条目有先后依赖

本仓 `* text=auto eol=lf` 在文件首部；V4 的 `…/assets/vendor/** -text` 与 `design-resources/** -text -whitespace` 是刻意按字节保真（许可登记按原文哈希校验、构建时逐字节校验 vendor 快照）。git attributes 后匹配的规则优先，所以合并时 V4 的 `-text` 条目必须排在本仓 catch-all **之后**；反过来若只取 V4 而丢掉 catch-all，本仓 catch-all 要修的 `fmt:check` 行尾伪影在 Windows 上可能复现（见 #19）。

### 5.D 哪些可以写成确定性脚本重贴（c 小问）

**可以脚本化（规则确定、结果可机检）：**

| 规则 | 输入 | 做法 | 机检 |
|---|---|---|---|
| S1 数据根字面量 | V4 全树 | `(?<![\w$])\.zcode(?![\-A-Za-z0-9_])` 且行内含 `homedir()` / `HOME` / `USERPROFILE` / `dataBaseDir` / `getDataBaseDir` / `resolveUserHomeDir` / `~/` → 改为 `ZCODE_DATA_ROOT_DIR_NAME` 或 `.yazcode`。**不碰**项目级 `.zcode`（`workingDirectory` / `cwd` / `projectRoot` / `join(base, ".zcode", …)` 的项目语义）。字面即确定的三类（`~/.zcode`、`.zcode/{cli,v2,server,worktrees}`、SQL 里的 `.zcode/workspace`）可无语境直接替换；启发式判为「项目级 / 语境不足」的行**必须人工复核**，已知有误判（R1 第 5 点） | `rg` 零残留 + 排除清单 |
| S2 用户可见路径字符串 | V4 全树 | `~/.zcode`、`$HOME/.zcode`、`/root/.zcode` → 对应 yazcode | 同上 |
| S3 i18n 产品名 | V4 的 5 个 locale | 只对**值**做 `\bZCode\b → yazcode`，不动 key；保留白名单（本仓保留的 6 行 en / 1 行 zh，如 `Z.AI (ZCode)`） | 值内零 `ZCode`（白名单外） |
| S4 i18n 本仓改动 | U0 / OURS / V4 三份 locale | key 级三方合并：上游未动的键取本仓值；两边都改的 11 + 11 键出人工清单；上游已删的键跟随删除；本仓独有键随其特性组裁决 | 输出清单可审 |
| S5 `YAZCODE_` 归一 | V4 的 `desktopRuntimeEnv.ts`、`zcodeEndpoint.ts`、`vite.config.ts`、`mise.toml`、`.env.example`、`dev-desktop-env.mjs`、`host-env-boundary.mjs` | 重贴本仓已验证的 6 类入口归一片段（均为小段插入，位置由符号名定位） | `env-names` 单测 + 宿主注入回归门禁 |
| S6 桌面身份 | `desktop-product-identity.mjs`、`electron-builder.config.js` 的身份 / publish / 协议段 | 上游未动 `desktop-product-identity.mjs`，可整文件取本仓 | — |
| S7 构建脚本 | `build-zcode.mjs`、`mise-run.mjs`、`installer.mjs`、`prebuilt-binary-extract.mjs` | V4 零改动或仅加 export，可整文件取本仓后补上游差异 | — |
| S8 配置追加 | `.oxfmtrc.json` / `.oxlintrc.json` / `knip.json` / `mise.toml` | 取 V4 文件，程序化追加本仓条目（ignore / entry / env 双写） | JSON 可解析、条目齐全 |
| S9 许可台账 | #12 定稿后的登记源 | 重跑生成器 | `licenses.mjs check --strict` |

**必须手工判断：**

| 项 | 原因 |
|---|---|
| `paths.ts`、`desktopDataBaseDirBootstrap.ts`、`entry-http.ts`、`stdioServices.ts`、`server-core/core.ts`、`desktop/src/main/index.ts` 的迁移 / env 锁挂接 | V4 改了所在函数的签名或同位置插入了别的语句（R2、R3） |
| `autoUpdater.ts` | V4 重构了 provider 与状态机（R6） |
| `electron-builder.config.js` | V4 新增多段打包逻辑，DMG contents 两边都改（R7） |
| `remoteCdn.ts`、`tsup.config.ts`、`prepare-prebuilds.mjs`、`publish-remote-assets.mjs` | 契约不同（R8），且先要用户裁定 |
| `licenses.mjs` 的豁免登记改写、`copied-components.json` 合并 | 逐条判断条目去留 |
| `NOTICE.md` 双语对齐 | 文档，且含失真行要改 |
| i18n 的 11 + 11 个键 | 两边语义都变了 |
| `classify` 的 AND 分支 | 要确认 V4 新增的 `OR` 分支与本仓 `AND` 分支叠加后的分类结果 |
| 「NEITHER」类的 14 行 `.zcode` 引用（附录 B） | 行内无足够语境判断用户级 / 项目级 |
| 常量型与匹配型路径：`zcode-agent-runtime.ts` 的 `nativeConfigDir`、`skillSourceFilter.ts`、`exportLogs.ts` 归档前缀、project-storage 的 SQL GLOB | 不是字面量替换能覆盖的，改错不报错、静默失效（R1 第 5 点） |
| 本仓现行漏网的 21 行（附录 B 确定性口径「本仓 main 现状」列） | 先判断哪些是刻意保留（如迁移日志里的旧根名），其余与补换牌一并处理 |
| 命名残留（附录 D） | 先定规则 |

---

## 6. 需用户裁定的事项

| # | 事项 | 选项 | 推荐 |
|---|---|---|---|
| ASK-1 | 许可表述。`LICENSE` = MIT（版权人 `ZCodium contributors`）、`package.json#license = "MIT"`、`LICENSE-APACHE` 另存。重基线后会再吸收 V4 的 3.15→4.0 全部新代码（上游以 Apache-2.0 发布） | (a) 维持现状；(b) `package.json#license` 改为 `"MIT AND Apache-2.0"` 或 `"SEE LICENSE IN LICENSE"`，LICENSE 补 yazcode 贡献者与上游版权说明；(c) 整体回到 Apache-2.0 | (b)。(a) 的根 `license: MIT` 对一个大部分代码是 Apache-2.0 的仓库是失实声明；LICENSE 的版权人既不含上游也不含 yazcode 贡献者。(c) 合规最简单但改变现有限制。这是法律判断，需用户定 |
| ASK-2 | 反馈 / 社区链接。`YAZCODE_ISSUES_URL = "https://github.com/ZCodium-project/ZCodium/issues"` [OURS officialPlatformPolicy.ts:141]、`config/default.json:2,5-6` 同值。`d0d52b539` 提交说明把它归为「上游专属标识保护」不随品牌替换；但自动更新已指向 `yachen4ever/yazcode`，用户点「问题反馈」会进上游（提交说明称其「不活跃」）的 issues | (a) 改指 `yachen4ever/yazcode/issues`；(b) 维持指上游 | (a)。两处指向不同仓库是不一致，且反馈入口是用户可见行为 |
| ASK-3 | deep link scheme。运行时注册的是 `yazcode`（[OURS desktopOAuthDeepLink.ts:415,436]、Linux `x-scheme-handler/yazcode` [:12]），但解析器 `desktopDeepLinkUrl.ts:1-2` 仍是 `zcode`（U0 原样未改），打包声明 `electron-builder.config.js:671` `schemes: ["zcode"]`，dev 壳 `devElectronAppBundle.mjs:4` 同。按代码路径，`yazcode://…` 链接不会被解析器识别（**推断**，未实跑；tests 目录无 `yazcode://` 断言，spec P0 验收第 2 条无测试覆盖）。macOS Info.plist 声明的还是 `zcode`，与官方客户端抢同一 scheme | (a) 全部统一为 `yazcode`（解析器、打包声明、dev 壳）；(b) 全部回退为 `zcode`；(c) 维持现状 | (a)。spec P0 的意图就是 `yazcode://`，现状是漏改 |
| ASK-4 | 版本 bundle id / AUMID 残留：`desktopFinderOpenFolderWorkflow.ts:8` `dev.zcode.app.finder-open-workflow`、`devElectronAppBundle.mjs:6` `dev.zcode.app.development`、`desktop-product-identity.mjs:87` 开发态 AUMID `cn.aminer.zcode` | (a) 随 appId 改为 `dev.yazcode.app.*`；(b) 维持 | (a)。已安装用户的 Finder 工作流与快捷方式会因 id 变化失效一次（**推断**，未验证），影响面小 |
| ASK-5 | beta 存储目录：`apps/zcode-cli/packages/cli/src/env.ts:140-141` 仍写 `~/.zcode-beta`，且写的变量名是过渡名 `ZCODIUM_STORAGE_DIR`（`d0d52b539` 漏改，注释写的是「新名 + 旧名双写」）。`ZCODIUM_` 过渡层（`env-names.ts:18-20`、`zcodeEndpoint.ts:94`、`hostEnvBoundary.ts`）是否退役 | (a) beta 目录改 `~/.yazcode-beta`、变量改 `YAZCODE_STORAGE_DIR`、`ZCODIUM_` 过渡层保留一版后删；(b) 维持 | (a)。beta 目录现状与官方 ZCode beta 共享，违背 F1 的隔离目的 |
| ASK-6 | 远端资产分发。本仓：GitHub Release 扁平布局（`prepare-prebuilds.mjs` → `publish-remote-assets.mjs` → `zz-*` 资产），客户端单源。上游 V4：Source Server 目录布局 + 构建期注入双 CDN 根。上游已删 `prepare-prebuilds`，本仓构建端失去底座 | (a) 取 V4 的 `stage:remote-assets` 构建链，另外写一个把 V4 产物改写成扁平布局的发布脚本，客户端保留本仓 `bundledBaseUrl`；(b) 取 V4 构建链，发布端保持 V4 目录布局（GitHub Release 不支持目录，需换托管）；(c) 维持本仓旧构建链（需把已删的 `prepare-prebuilds.mjs` 接到 V4 的依赖上） | (a)。改动最小且不动托管。本仓 `packages/desktop/specs/remote-assets-github-release.md` 与 2026-10-02 后未动的 `packages/desktop/tests/remote-assets-github-release.test.mjs` 随此更新 |
| ASK-7 | P1a 名单是否扩充。V4 新增的对外 / 半对外变量：`ZCODE_CREDENTIALS_FILE`、`ZCODE_PRODUCTION_BASE_URL`、`ZCODE_TEST_BASE_URL`、`ZAI_*`；`.env.example` 里 `YAZCODE_REMOTE_ASSET_CDN_BASE_URL` 的示例值仍指官方 CDN 与版本 `3.14.0` | (a) 名单保持 17 个，新变量沿用旧名；(b) 把确实会出现在用户 / CI 环境的新变量纳入 | (a)，并在 spec 里写明「V4 新增变量不纳入」的理由，避免下次再议 |
| ASK-8 | 版本号。CHANGELOG 勘误写明「下一个引入上游变更的批次为 26.6.0」[OURS CHANGELOG.md:7-11]，此后 26.5.x 一直 z 位递增到 26.5.15。整体重基线到 4.0.0 是最大的一次上游引入 | (a) `26.6.0`；(b) 启用新号段（如 `27.0.0`）标识新底座 | (a)。按既有口径 26.6.0 就是为此预留的；(b) 需要先改口径 |
| ASK-9 | ZCodium 时代遗留。(i) `upstream-audit.yml`（每 30 分钟 cron，硬编码向 `ZCodium-project/ZCodium` 写 issue）、`assistant.yml`、`assistant-review.yml`、`audit-pr-closed.yml`，2026-10-02 后未动；(ii) `.github/changelog-zh.json` + `scripts/render-release-changelog.mjs`（按提交生成双语 changelog，翻译表最后一次更新是 2026-09-30 的 v3.14.7 条目），`release.yml:178` 仍在调用 | (i) (a) 全部删除；(b) 保留；(ii) (a) 删除渲染脚本与翻译表，release 说明改为只含安装说明 + 指向 CHANGELOG.md；(b) 保留 | (i)(a)、(ii)(a)。(i) 若在 yazcode 仓库里是启用状态，按脚本内容它要么因无权限每 30 分钟失败一次、要么向上游仓库写 issue（**推断**，未验证实际是否启用；请用户在 GitHub Actions 设置里核对）；(ii) 翻译表自 2026-09-30 起未更新，此后的提交（含 26.x 全部版本）都没有翻译条目，渲染只会产出隐藏 TODO |
| ASK-10 | fa-IR locale。本仓有 `packages/ui/src/i18n/locales/fa.ts`（550 KB）与 CLI 侧 `fa.ts`；V4 的 locale 集合是 ja-JP / ko-KR / ru-RU，且 `Locale` 类型改为由 `SUPPORTED_LOCALES` 派生。产品名换牌范围取决于保留哪些语言 | (a) 保留 fa-IR 并接入 V4 的 locale 基础设施；(b) 退役 fa-IR | 归 i18n 组主裁；G1 只要求裁定后对保留的每个 locale 执行 S3 |
| ASK-11 | 远端 SSH 主机上的 agent 根目录用哪个（附录 D-10） | (a) 统一为 `~/.yazcode/server`（改 `REMOTE_BASE` 及同目录 shell 字符串，与 spec、zcode-server-cli 一致）；(b) 统一为 `~/.zcode/server`（改回 zcode-server-cli 与 spec，与 V4 契约一致） | (a)。与 F1 的隔离目的、已发布的 spec 一致；代价是已有远端主机会在新目录重新部署一次（spec 已把它列为已知风险） |

另有不需要裁定、但重贴时必须一并修正的两处事实错误：附录 D-6（NOTICE 的 Computer Use 行）与 D-11（`skillSourceFilter.ts` 的来源判断在本仓数据根下失效）。

---

## 附录 A　换牌 token 映射表

三代演进：ZCode（上游）→ ZCode Open Audit（`4d811fc1a`）→ ZCodium（`de3eb92bc`）→ zcodium（小写过渡，2026-10-02）→ yazcode（2026-10-03）。下表是「上游 → 本仓现行」的净映射。

### A.1 改了的

| 类别 | 上游（V4 现状） | 本仓现行 | 证据 |
|---|---|---|---|
| 用户级数据根目录 | `~/.zcode` | `~/.yazcode`（常量 `ZCODE_DATA_ROOT_DIR_NAME`） | [OURS packages/shared/src/data-root.ts:9] |
| 数据根迁移标记 | 无 | `.migrated-to-yazcode`；legacy 源 `.zcodium`、`.zcode` | [OURS data-root.ts:11-19] |
| 对外环境变量前缀（17 个） | `ZCODE_` | `YAZCODE_`（读时兼容 `ZCODIUM_`、`ZCODE_`） | [OURS env-names.ts:53-71] |
| 17 个变量 | `ZCODE_{DATA_BASE_DIR, BASE_URL, CDN_BASE_URL, DEPS_BASE_URL, DIST_BASE_URL, REMOTE_ASSET_CDN_BASE_URL, CONVERSATION_SHARE_WEB_URL, BUILTIN_PROVIDER_CONFIG_FILE, PERSONAL_PROVIDER_CONFIG_FILE, STORAGE_DIR, SERVER_WORKSPACE, SERVER_AUTH_TOKEN, PROJECT_DIR, DIST_HOME, DIST_BIN_DIR, PLUGIN_ROOT, PLUGIN_DATA}` | 同名 `YAZCODE_*` | 同上 |
| CLI bin 名 | `zcode` | `yazcode`（仍指向 `./dist/zcode.cjs`） | [OURS apps/zcode-cli/packages/cli/package.json] |
| CLI 命令名（帮助文案） | `CLI_COMMAND_NAME = "zcode"` | `"yazcode"` | [OURS cli/src/process-name.ts:1] |
| CLI 安装目录 | `$HOME/.zcode/runtime` | `$HOME/.yazcode/runtime`（`YAZCODE_DIST_HOME` 优先于 `ZCODE_DIST_HOME`） | [OURS scripts/zcode-distribution/installer.mjs:8-9] |
| CLI 发行包目录名 / tarball 名 | `zcode` / `zcode-<ver>.tar.gz` | `yazcode` / `yazcode-<ver>.tar.gz` | [OURS scripts/build-zcode.mjs:26,267] |
| deep link scheme（注册侧） | `zcode` | `yazcode`（Linux MIME、`setAsDefaultProtocolClient`、OAuth `redirectUri`、Finder 工作流 URL） | [OURS desktopOAuthDeepLink.ts:415]、[desktopLinuxDeepLinkRegistration.ts:12]、[oauth/providers/configUtils.ts:7]、[desktopFinderOpenFolderWorkflow.ts:26] |
| 桌面 appId | `dev.zcode.app` | `dev.yazcode.app` | [OURS desktop-product-identity.mjs:10] |
| productName | `ZCode` / `ZCode Preview` | `yazcode` / `yazcode Preview` | [OURS :11,20] |
| Linux 可执行名 / 包名 | `zcode` / `zcode-preview` | `yazcode` / `yazcode-preview` | [OURS :12-13,21-22] |
| Linux 桌面文件名 | `zcode.desktop` | `yazcode.desktop` | [OURS desktopLinuxDeepLinkRegistration.ts:11] |
| 窗口标题前缀匹配 | `"ZCode"`、`"ZCode - "` | `"yazcode"`、`"yazcode - "` | [OURS packages/shared/src/process-names.ts:52,60] |
| i18n 文案里的产品名 | `ZCode`、`ZCode Agent`、`ZCode MCP`、`ZCode Computer Use` | `yazcode`、`yazcode Agent`、`yazcode MCP`、`yazcode Computer Use` | [OURS en-US.ts]：`yazcode Agent` 9 处、`yazcode MCP` 5 处、`yazcode Computer Use` 2 处 |
| 原生菜单 / 托盘 | `关于 ZCode`、`tray.tooltip: "ZCode"`、`打开 ZCode` | `关于 yazcode`、`"yazcode"`、`打开 yazcode` | [OURS packages/shared/src/desktopMenu.ts] |
| 关于窗口 | `ZCode` | `ABOUT_APPLICATION_NAME = "yazcode"`；版权行 `© <年> yazcode` | [OURS packages/desktop/src/main/about.ts:55,72-93] |
| Web 页面标题 | `ZCode - Sign In`、`ZCode - Web` | `yazcode - Sign In`、`yazcode - Web` | [OURS packages/web/src/main.tsx] |
| 图标 `alt` / `aria-label` | `"ZCode"` | `"yazcode"` | [OURS DesktopTopOverlay.tsx:1428]、[index.html] |
| 安装器日志 / 文案 | `ZCode` | `yazcode` | [OURS packages/desktop/build/installer.nsh] |
| 自动更新源 | 官方 CDN / 服务端清单 | `github` provider，`owner: yachen4ever`，`repo: yazcode` | [OURS autoUpdater.ts:763-767]、[electron-builder.config.js:795-797] |
| 远端资产组件 id | `glm` | `agent-runtime` | 2026-10-03 提交「fix(release): 远程资产组件 id 去品牌化，GLM → agent-runtime」；[OURS packages/server/src/remote/remoteAssetCache.ts]、[packages/shared/src/remoteResourcePackages.ts]、[scripts/prepare-prebuilds.mjs] |
| 图标 / logo 资源 | 上游 logo | ZCodium 透明图标 + `public/logo/open-audit.svg` | `public/logo/icons/*` 11 个 |

### A.2 刻意保留 `zcode` / `ZCode` 不改的（规则）

| 规则 | 例 | 证据 |
|---|---|---|
| workspace 包名与目录名 | `@zcode/*`（源码口径 OURS 2,138 文件 3,715 处；V4 3,062 文件 5,589 处）、`apps/zcode-cli`、`packages/zcode-cua`、`packages/zcode-server-cli`、目录 `zcode-agent/`、`zcode-protocol/` | — |
| 内部标识符 / 类型名 / 函数名 | `ZCodeAgentService`、`getZCodeDataRootDir`、`ZCODE_DATA_ROOT_DIR_NAME`、`ZCodeRuntimeEnv`、`IZCodeSessionService` | [OURS packages/shared/src/data-root.ts:9]、[paths.ts:73] |
| 进程间内部环境变量（约 330 个 `ZCODE_*`） | `ZCODE_ENV`、`ZCODE_RUNTIME_ENV`、`ZCODE_WINDOWS_APP_INSTALL_DIR`、`ZCODE_UPDATE_FEED_URL`、`ZCODE_AUTO_UPDATE_DEV*`、`ZCODE_APP_VERSION`、`ZCODE_PREVIEW_IDENTITY` | 源码口径 OURS 345 文件 1,848 处 `ZCODE_`；[OURS docs/specs/p1a-external-env-renames.md:26] |
| 17 个改名变量的**内部流转键** | 进程内仍以 `ZCODE_*` 为键，只在入口归一 | [OURS zcodeEndpoint.ts] `pickProductEndpointEnv` |
| 项目级 `.zcode/` 目录 | 工作区内 `.zcode/{skills,commands,agents,plugins,config.json,workflows}`、`.zcode-plugin/`、`.zcode-site.json` | [OURS docs/specs/zcodium-data-root.md:19-20]；[OURS adapters/src/commands/roots.ts] `PROJECT_ZCODE_DIR` |
| `.zcodeignore` | 项目级忽略文件 | [OURS .gitignore] |
| `.zcode-dev-home` | dev 隔离目录名（2026-10-02 曾改名后回滚：`0b6f6cbb2`「撤销隔离目录名更名」） | [OURS mise.toml:20] |
| 构建产物名 | `dist/zcode.cjs`、`dist/zcode/releases/*` | [OURS cli/package.json] `main` |
| 代码内日志 / 错误消息 / 注释里的 `ZCode` | `packages/services/src/zcode-agent/*` 108 行保持 `ZCode agent process …` | 对比 [V4] 同目录 121 行 |
| CLI 进程标题 | `CLI_PROCESS_NAME = "zcode-cli"` | [OURS cli/src/process-name.ts:2] |
| 协议契约字符串 | `X-ZCode-Official-Endpoint-Error`、`X-ZCode-App-Version`（HTTP 头）、MCP 扩展键 `experimental["zcode/…"]`、wire 字段 `zcode_type`、preload 桥 `window.zcode` | [V4 bootstrap/src/official-command-endpoint/contract.ts:14]、[V4 shared/src/mcp-apps/contract.ts] |
| 系统凭据存储服务名 | `SYSTEM_SERVICE = "ZCode Credential Encryption"` | [V4 shared/src/credential-security/systemCredentialCipher.ts:37]（V4 新增；改它会让已存凭据找不到） |
| 上游归属声明 | `Modified by ZCode:`（Apache-2.0 改编文件声明，生成器校验其存在） | [V4 third-party/README.md] |
| `window.zcode`（AGENTS.md 里禁止 UI 直接调用的那个桥） | 同上 | — |
| i18n 里指代官方服务的 `ZCode` | `These are Z.AI (ZCode) services…`、iLink / Bots 文案里的 `ZCode` | [OURS en-US.ts:2424,607-632,787]（共 6 行） |
| 资产服务 URL 路径段 | `http://<host>:12345/zcode`、`…/zcode/deps` | [OURS packages/shared/src/intranetDefaults.ts:21-22,44] |
| vendored 上游目录结构 | `vendor/openviking/zcode/hosts/zcode/host.mjs` | — |

### A.3 既不在「改了」也不在「刻意保留」里、处于不一致状态的

见附录 D：deep link 解析器（D-1）、beta 存储目录（D-5）、bundle id（D-3）、反馈链接（D-4）、远端 agent 目录（D-10）、技能来源过滤（D-11）、其余残留（D-12）。

---

## 附录 B　上游 V4 新增文件里需补换牌的点

范围：V4 有而 OURS 没有的 12,432 个路径，限 `packages/**` 与 `apps/zcode-cli/packages/**`，排除 `node_modules`、`dist`、`*.md`、测试、fixtures、e2e 脚本。

### B.1 汇总

| 类别 | 行 | 文件 | 备注 |
|---|---|---|---|
| 用户级数据根 `.zcode`（行内有 home / dataBaseDir 语境） | 39 | 22 | 产品代码 30 行 / 19 文件；i18n 9 行 / 3 文件；插件 skill 脚本 6 行 / 3 文件（含在产品代码内） |
| `.zcode` 语境不足、需人判 | 14 | 8 | 见 B.4 |
| 被启发式判为「项目级」但实为用户级 | 2 | 2 | `packages/services/src/project-storage/{default-workspace/migration.ts:12, migrate-projects.ts:149}`：SQL `GLOB '*/.zcode/workspace/default'` / `NOT GLOB '*/.zcode/workspace/*'`，匹配的是数据根下的对话默认工作目录 `{dataBaseDir}/.zcode/workspace/default`，**必须换牌**，否则项目迁移漏识别 |
| 真项目级 `.zcode`（**不改**） | 3 | 3 | `dynamic-mcp-config.ts:46`、`runtime-subagents/contract.example.ts:5`、`subagentRuntimeConfig.ts:200` |
| 17 个对外环境变量 | 40 | 16 | 产品代码 4 行 / 4 文件；5 个官方插件的清单模板变量 13 行 / 6 文件；e2e 脚本 23 行 / 6 文件 |
| 用户可见产品名——i18n | 324 | 3 | `ja-JP.ts` 132、`ko-KR.ts` 60、`ru-RU.ts` 132（独立 `ZCode` 词所在行） |
| 用户可见产品名——非 i18n 硬编码字符串 | 107 | 43 | 其中 `zcode-site-plugin` 31 行 / 5 文件，e2e / mock 脚本 4 行 |

上表的「用户级 / 项目级」是按行内关键词的**启发式**分类，会误判（上表第 3 行就是一例）。另给一组**不含语境判断、字面即确定**的口径（非注释、非测试）：

| 确定性模式 | 上游新增文件 | V4 全树 | 本仓 main 现状 |
|---|---|---|---|
| `~/.zcode`、`$HOME/.zcode`、`/root/.zcode` 字面量 | 25 行 / 9 文件 | 54 行 / 29 文件 | 10 行 / 8 文件 |
| `.zcode/{cli,v2,server,worktrees}` 子目录 | 21 行 / 8 文件 | 46 行 / 23 文件 | 11 行 / 8 文件 |
| SQL / GLOB 里的 `.zcode/workspace` | 2 行 / 2 文件 | 2 行 / 2 文件 | 0 |

「本仓 main 现状」这一列不为零，说明**本仓现行换牌本身就有漏网**（见附录 D-10 ~ D-12）；重贴时不能把「本仓已换牌」当作已完成，这 21 行要一并处理。另有 121 行命中上述模式但位于注释行（V4 全树口径，未计入上表）。

作为基数，V4 **全树**同口径的对应量：对外环境变量 125 行 / 59 文件；启发式判为用户级的数据根引用 119 行 / 72 文件（另语境不足 92 行 / 49 文件；判为项目级 16 行 / 14 文件，其中 2 行 SQL GLOB 实为用户级、14 行真项目级不改）；i18n `ZCode` 618 行 / 5 文件（en-US 147、zh-CN 147、ja-JP 132、ko-KR 60、ru-RU 132；CLI 侧 i18n 另 4 行）；非 i18n 硬编码产品名 633 行 / 204 文件（其中 `packages/services/src/zcode-agent` 121 行属本仓刻意保留的日志类）。重贴时本仓已有换牌补丁会覆盖其中与 3.14 重叠的部分，补换牌的实际工作量 = V4 全树量 − 本仓已换牌量（`.yazcode` 87 文件、`YAZCODE_` 20 文件、`yazcode` 137 文件）+ 上游新增部分。

### B.2 数据根代表清单（上游新增文件，产品代码）

```
apps/zcode-cli/packages/adapters/src/memory-diagnostics/index.ts:107          join(homedir(), ".zcode", "cli", …)
apps/zcode-cli/packages/adapters/src/browser/storage-state.ts:51               [".zcode", "cli", "browser-state.json"]
apps/zcode-cli/packages/bootstrap/src/provider-endpoint-routing-source-headers.ts:50   join(dataBaseDir, ".zcode", "v2", "telemetry-state.json")
apps/zcode-cli/packages/telemetry/src/bootstrap.ts:228                         join(homedir(), ".zcode", "v2", "telemetry-state.json")
apps/zcode-cli/packages/office-runtime/src/adapters/files.ts:194               join(base, ".zcode", "document-imports")
apps/zcode-cli/packages/restore-legacy-sessions-plugin/skills/…/{restore-conversation,scan-legacy-sessions}.mjs   6 处 ~/.zcode/{v2/sessions,v2/tasks-index.sqlite,cli/db/db.sqlite}
apps/zcode-cli/packages/zcode-cua-plugin/scripts/sync-cache.mjs:48,60           ~/.zcode/cli/plugins/{marketplaces,cache}/…
packages/desktop/src/host/sourceServerDirectory.ts:173                          join(getDataBaseDir(), ".zcode", "v2", "tasks-index.sqlite")
packages/desktop/src/main/desktopApplicationLocaleBootstrap.ts:22               join(homePath, ".zcode", "v2", "setting.json")
packages/server/src/source-server/sourceServerProbe.ts:24-25                     "$HOME/.zcode/server"、"$HOME/.zcode/server/bin/zcode"
packages/server/src/source-server/transportAdapter.ts:168-170,260               ~/.zcode/server（读路径、shell、bootstrap 归档）
packages/services/src/data-sync/commandDataSync.ts:38,232                       join(resolveUserHomeDir(), ".zcode", "commands") / ".zcode","cli"
packages/services/src/data-sync/hookDataSync.ts:40、skillDataSync.ts:55          join(resolveUserHomeDir(), ".zcode", "cli", "config.json")
packages/services/src/onboarding/localUsageEvidence.ts:33,94                     ~/.zcode/cli/db/db.sqlite、~/.zcode/cli/config.json
packages/services/src/session/sourceServerWorkspaceAliasRepo.ts:302,304          getDataBaseDir()/.zcode/{cli/db/db.sqlite,server/migration-backups}
packages/services/src/telemetry/telemetryCore.ts:134,141                         .zcode/v2/telemetry-state.{json,lock}
packages/shared/src/managed-worktree/layout.ts:7                                MANAGED_WORKTREE_HOME_SEGMENTS = [".zcode", "worktrees"]
packages/ui/src/components/workflow-timeline/workflowRunSave.ts:28              `~/.zcode/workflows/${file}`
packages/ui/src/settings/commandsSettingsShared.ts:22                           pathHint: "~/.zcode/commands"
packages/ui/src/i18n/locales/{ja-JP,ko-KR,ru-RU}.ts                             ~/.zcode/server、~/.zcode/plugins、「~/.zcode 目录」各 3 行
```

注意 `commandDataSync.ts:38`：`source === "zcode" ? ".zcode" : ".agents"`——这里的 `"zcode"` 是**数据来源标识**（与 `"agents"` 并列），属于协议值，不应换牌；只有路径段 `.zcode` 要换。

### B.3 对外环境变量代表清单（上游新增文件）

产品代码：

```
packages/zcode-server-cli/src/runtime/updateHandoff.ts:45                                      ZCODE_DATA_BASE_DIR（写入子进程 env）
apps/zcode-cli/packages/bootstrap/src/provider-endpoint-routing-source-headers.ts:15,50         ZCODE_DATA_BASE_DIR_ENV_KEY
packages/services/src/git/managed-worktree/gitWorktreeRepo.ts:146（注释）
packages/shared/src/managed-worktree/trust-identity.ts:20（注释）
```

插件清单模板变量（宿主加载时展开，展开逻辑是否依赖变量名需核）：

```
apps/zcode-cli/packages/{android-emulator-plugin,ios-simulator-plugin,presentations-plugin,zcode-site-plugin}/.zcode-plugin/plugin.json    ${ZCODE_PLUGIN_ROOT} ${ZCODE_PROJECT_DIR} ${ZCODE_PLUGIN_DATA}
apps/zcode-cli/packages/image-search-plugin/{.mcp.json,.zcode-plugin/plugin.json}    ${ZCODE_BASE_URL}/api/v1/mcp/server/image_search
```

其余 23 行 / 7 个文件在 `packages/desktop/wdio.conf.ts`、`packages/desktop/scripts/{ensure-e2e-desktop-build,auto-update-ca-constraints-smoke}.mjs`、`packages/desktop/scripts/mcp-apps-host-fixture/{agent,model}.ts`，属测试设施。

### B.4 语境不足、需人判的 `.zcode` 引用（上游新增文件）

```
apps/zcode-cli/packages/adapters/src/browser/storage-state.ts:51
apps/zcode-cli/packages/adapters/src/skills/catalog.ts:43                  const ZCODE_DIR = ".zcode"（待确认是项目级还是用户级）
apps/zcode-cli/packages/office-runtime/src/adapters/files.ts:194
apps/zcode-cli/packages/zcode-cua-plugin/scripts/sync-cache.mjs:48
packages/ui/src/i18n/locales/{ja-JP,ko-KR,ru-RU}.ts                        「.zcode/v2 后缀不可更改」（数据根后缀文案，本仓已改为 .yazcode/v2）
packages/zcode-server-cli/scripts/verify-proxy-stdio-docker.mjs:66-116     7 处 /root/.zcode/server（docker 验证脚本）
```

### B.5 非 i18n 硬编码产品名代表清单（上游新增文件）

用户可见、应换牌的：

```
apps/zcode-cli/packages/office-runtime/ui/i18n.ts:115,206                 contextFailed: "ZCode did not accept the reference." / "ZCode 未接受该引用。"
apps/zcode-cli/packages/core/src/mcp/runtime/session.ts:73                 …authorize it in the ZCode MCP settings
apps/zcode-cli/packages/core/src/tool/handlers/wait-for-mcp-servers.ts:44-45、plugin-discovery.ts:62    工具描述
apps/zcode-cli/packages/core/src/runtime/helpers/conversation-quotes.ts:21  提示词
packages/desktop/src/main/file-open-apps/executableOpenGuard.ts:150         title: "ZCode"
packages/desktop/src/main/pluginSandbox/{host.ts:167,permissionGate.ts:112,permissions.ts:118,128}   "ZCode Gen UI"、沙箱权限说明（中英）
packages/desktop/src/renderer/plugin-sandbox.html:6                        <title>ZCode Plugin Sandbox</title>
packages/desktop/src/host/sourceServerConnectionManager.ts:107
packages/server/src/source-server/sourceServerProbe.ts:118
packages/ui/src/highspeed/{HighspeedShareNoticeCard.tsx:77,highspeedShare.ts:134}
packages/ui/src/root/PostUpdateReleaseNotesDialog.tsx:52                    alt="ZCode"
packages/ui/src/v4/officeSuggestedPrompts.ts:336-346
packages/web-share/index.html:8、packages/web-share/src/main.tsx:113,134
packages/web/src/share/ConversationShareLandingPage.tsx:106-191,485
packages/web/src/share-manage/ConversationShareManagePage.tsx:114-172
packages/web/src/web-remote-control/{domain/webRemoteControlScreenCopy.ts,ui/webRemoteControlBrand.tsx,ui/webRemoteControlConnectionSheet.ts,ui/webRemoteControlDeviceListPage.ts}
packages/zcode-server-cli/src/runtime/updateHandoff.ts:67,92、server-core/proxyStdio.ts:35,51   "ZCode Server daemon …"
```

不换牌的（协议 / 归属 / 系统标识）：

```
apps/zcode-cli/packages/bootstrap/src/official-command-endpoint/contract.ts:14、endpoint.ts:148    X-ZCode-* HTTP 头
packages/services/src/marketing-touch/marketingTouchService.ts:45                           X-ZCode-App-Version
apps/zcode-cli/packages/design-plugin/skills/design/design-resources/design-skeletons/**/…     <!-- Modified by ZCode: … -->（6 处，许可声明）
packages/shared/src/credential-security/systemCredentialCipher.ts:37                         SYSTEM_SERVICE（另 :698 错误文案含 ZCode，可换）
apps/zcode-cli/packages/zcode-site-plugin/**（31 行）                                       官方 Sites 服务文案；本仓默认关闭官方服务
```

---

## 附录 C　ZCodium 时代提交（本组相关）

| 提交 | 日期 | 内容 |
|---|---|---|
| `4d811fc1a` | 2026-09-21 | rebrand the app as ZCode Open Audit（56 文件） |
| `de3eb92bc` | 2026-09-21 | rename the project to ZCodium（36 文件） |
| `17c77f0e6` | 2026-09-21 | 自动更新指向自家 GitHub Releases |
| `3f13140b7` / `0a97c3849` / `db1c476a8` / `3cefd7b96` | 2026-09-22 | MIT 再许可、LICENSE 保持纯 MIT、README/NOTICE 英文化、derivative work 声明 |
| `326327498` | 2026-09-22 | 原生菜单 / 托盘 / 窗口标题去 ZCode |
| `3423a9b04` / `a7b1f23a2` / `0c4e115c2` | 2026-09-22 ~ 30 | 日期式审计版本、双语 changelog、checksums |
| `87e0a0ead` | 2026-09-28 | 远端资产走 GitHub Releases |

yazcode 时代：`c0e510589`、`97c5e168b`、`0a04b2bb2`（2026-10-02），`d0d52b539`、`92b3be191`（2026-10-03）。

---

## 附录 D　本仓现存的不一致（重贴前需先定规则）

这些不是重基线引入的，是 main 当前就存在的；按「不一致必须深究」逐条给出根因。

| # | 现象 | 根因 | 同类风险面 |
|---|---|---|---|
| D-1 | deep link 注册 `yazcode`、解析 `zcode`（详见 ASK-3） | `97c5e168b`（P0）的文件清单（17 个）不含 `desktopDeepLinkUrl.ts`、`electron-builder.config.js`、`devElectronAppBundle.mjs`；`schemes: ["zcode"]` 自 U0 起无任何提交改过（`git log -S` 只有 `872ad960`）。spec P0 声称「覆盖桌面协议注册」但无测试 | 分享导入（`yazcode://share/import`）、工作区打开、OAuth 回调三条链路 |
| D-2 | `readExternalEnvVar` 只包了 6 处、`writeExternalEnvVar` 0 处生产调用，spec 却按「读取端 / 写入端」描述 | `0a04b2bb2` 实际采用的是入口归一（`desktopRuntimeEnv.ts` 双写、`pickProductEndpointEnv` 映射），spec 没有按实现订正；`writeExternalEnvVar` 成了只有测试调用的死代码 | spec 与实现漂移会让后续维护者按 spec 去找不存在的包裹点 |
| D-3 | `dev.zcode.app.*` bundle id 与 `cn.aminer.zcode` AUMID 残留（详见 ASK-4） | `git log -S` 确认三处自 U0 起**没有任何提交改过**：ZCodium 的两次改名（`4d811fc1a`、`de3eb92bc`）与 yazcode 的 P0（`97c5e168b`）都没把它们纳入。P0 改了 `desktopFinderOpenFolderWorkflow.ts` 的 URL（`zcode://` → `zcodium://`）却没改同文件 8 行的 bundle id | 三代改名提交的「身份清单」都不完整；同类是 D-1 的三处（同样自 U0 起未改） |
| D-4 | `YAZCODE_ISSUES_URL` 与 `config/default.json` 指向 ZCodium 上游 issues；`electron-builder.config.js:464-467` `homepage` 指 `zcodium-project.github.io`、`author.email` 是 ZCodium 维护者邮箱；`packages/desktop/package.json:5` `author: "ZCodium contributors"` | ZCodium 时代的值；`d0d52b539` 把「上游 repo / releases / 站点域名」列为保护对象不替换，但其中反馈链接是面向本产品用户的功能而非归属声明 | 安装包元数据（deb 校验 homepage / author.email）、关于页 |
| D-5 | beta 存储目录 `~/.zcode-beta` + 变量名 `ZCODIUM_STORAGE_DIR`（[OURS cli/src/env.ts:140-141]） | `git log -S` 确认这两行是 `d0d52b539`（ZCODIUM → YAZCODE 改名提交）**自己新写的**：它把原来的 `readExternalEnvVar(env, "ZCODE_STORAGE_DIR") = join(homedir(), ".zcode-beta")` 改写成「双写」，注释写「新名 + 旧名双写」，但新名写成了 `ZCODIUM_STORAGE_DIR`，目录也没换牌 | 同一提交里其它「新写的代码行」是否也沿用了过渡名：全仓 `ZCODIUM_` 生产字面量共 5 处，除这处外是 `env-names.ts:19` 的过渡层名构造（刻意）、`zcodeEndpoint.ts:94` 的过渡层读取（刻意）、`hostEnvBoundary.ts:38,41` 的剥离白名单两条（刻意）——即这一处是唯一的漏网 |
| D-6 | `NOTICE.md:28` / `NOTICE.zh-CN.md:28` 声明「本仓库随附的 Computer Use 包为不可用占位实现，调用会返回不可用错误」 | 该行是 U0 上游原文，ZCodium 2026-09-22 英译时保留；2026-10-06 本仓「移植 axiom-desu/ZCodium 的 Computer Use 实现，替换 fail-closed 占位包」后未更新 NOTICE（[OURS packages/zcode-cua/index.js:1-11] 已是 `@trycua/cua-driver` 真实现） | 合规声明与实现不符；同类：`third-party/README.md`、`packages/desktop/specs/no-official-platform*.md` 里可能还有按 U0 事实写的句子，本次未逐句核对 |
| D-7 | `packages/desktop/specs/github-updates.md:6` 写「使用 electron-updater 内置 generic provider」，实现是 `provider: "github"` | 2026-09-30 为修 prerelease 404 改了实现（`autoUpdater.ts:760-762` 注释），spec 未回写 | — |
| D-8 | `.tmp-wer.py`（879 字节，读 Windows Error Reporting 的调试脚本）在仓库根目录 | 2026-10-09 `5ccb09abe` 排查崩溃时误提交 | 重基线时丢弃 |
| D-9 | 任务描述把 `scripts/intranetDefaults.mjs` / `INTRANET_MACHINE_HOST` 列为本仓定制 | 实为上游机制，三方逐字节相同；本仓只有 `packages/shared/src/intranetDefaults.ts` 的 3 行 | 评估文档里的「本仓定制清单」可能有其它条目也是上游自带，本次只核了这一条 |
| D-10 | 远端 SSH 主机上的 agent 目录。spec 的「已知风险」写「新版桌面会在远端 `~/.yazcode/server` 重新布局」[OURS docs/specs/zcodium-data-root.md:44-45]；实现里 `packages/server/src/remote/deployShared.ts:7` 是 `REMOTE_BASE = "~/.zcode/server"`，被 `remote/{deploy,remoteDeployLock,zcodeAgentDeploy,runtimeToolDeploy,remoteAssetLiveIdentity}.ts`、`connect.ts:362,388`、`zcodeAgentBundleWrapper.ts:15-16` 使用。同时 `packages/zcode-server-cli/src/runtime/paths.ts:24-27` 的 `getDefaultServerDataRoot()` 是 `~/.yazcode/server` | 两条远端链路的根目录不一致：U0 时两者都是 `~/.zcode/server`；`c0e510589` 与 `d0d52b539` 改了 zcode-server-cli 的 `paths.ts`，但没有触及 `packages/server/src/remote/deployShared.ts`（`git log` 显示该文件自 U0 起无任何提交），`d0d52b539` 在 remote 目录下只改了 `remoteAssetCache.ts` 的组件 id。spec 按意图写，未按实现核对 | 远端部署的 node / server / agents / `.deploy.lock` / `.asset-components` 全部落在 `~/.zcode/server`，与官方客户端在远端共用一个目录；与 zcode-server-cli 的默认 `--server-root` 不一致（见 ASK-11） |
| D-11 | `packages/ui/src/lib/skillSourceFilter.ts:7,10` 用子串 `/.zcode/skills/`、`/.zcode/cli/plugins/cache/` 判定技能来源为内置；本仓数据根是 `.yazcode`，`/.yazcode/skills/` 不含 `/.zcode/skills/` 子串 | 该文件自 U0 起无任何提交（`git log`）；两次数据根改名提交按 `~/.zcode` 与 `join(…, ".zcode", …)` 字面量替换，这种**不含 home 语境的子串匹配**扫不到（已确认代码事实；用户可见影响为推断：`filterSkillsForProvider` 在 `/` 面板、`$` 技能提及、设置页技能列表三处使用，本仓用户级技能与插件缓存技能会被判为 `unknown`） | 所有以 `.zcode/…` 为子串 / 前缀 / 后缀做判断的代码；V4 同文件未改（[V4 :7,10]），重贴后仍失效 |
| D-12 | 其余残留的用户级 `.zcode` 引用（已确认存在，是否刻意未逐一确认）：`packages/ui/src/onboarding/OnboardingDialog.tsx:320` 回退值 `~/.zcode/AGENTS.md`；`apps/zcode-cli/packages/core/src/tool/handlers/list-saved-workflows.ts:29` 工具描述里的 `~/.zcode/workflows`；`packages/shared/src/zcode-slash-command-help.ts:47` 帮助文案；`packages/desktop/src/main/exportLogs.ts:764,1144` 归档前缀 `.zcode/cli/log`；`packages/ui/src/BotsDialog/AstrBotSettingsCard.tsx:16` `.zcode/v2/bots-bridge.runtime.v2.json` | 同 D-11：不在批量替换覆盖面内。另有 2 处属刻意保留——`paths.ts:133` 迁移失败日志里的旧根名、`TaskActionMenuContent.tsx:188` 的 JSX 注释 | 与 D-11 合并处理 |
