urceFilter.ts` 的来源判断在本仓数据根下失效）。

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

「本仓 main 现状」这一列不