# Spec：账号体系剥离后的 UI 残留清理与 i18n 完备性门禁

来源：#87（底部身份区）、#88（zh-CN 缺失键 + 门禁）、#89（设置“Z.AI 服务”死页）。
背景：v4.0.0 确定性重基线把上游账号体系相关 UI 恢复回来，而本仓没有智谱账号体系，
这些入口没有真实行为或会直接暴露未翻译的 key。

## 1. 侧栏底部身份区

- 身份区固定显示产品名 `yazcode` 与构建版本 `v{ZCODE_VERSION}`；版本号来自 `@zcode/shared` 的
  `ZCODE_VERSION`（bundler define 注入），不在 UI 另建版本来源。
- 不得出现 `连接使用 / Connect`、登录、退出、OAuth 恢复 loading、账号 ID / 复制 ID、
  套餐徽标、奖励入口等账号体系 UI。身份区只作为本地偏好菜单入口。
- 菜单只保留本地偏好：语言、主题、界面模式、桌面端缩放（以及设置按钮、远控入口）。
- 桌面与手机 Web 共用同一 footer 组件，布局折叠语义不变。

## 2. 设置导航中的“Z.AI 服务”

- 设置侧栏、设置搜索、设置深链（`SettingsSectionId`）不再包含 `officialServices` 分区；
  旧深链或历史本地偏好落到默认分区（`general`），不得导航到空白页。
- `OfficialServicesSettingsSection` 属死组件，直接删除。
- 服务层的 `officialServices` 设置 schema 与 `setOfficialServiceSwitches` 投影**保留**：
  它仍由配置/环境变量读取，本 spec 只约束 UI 与导航暴露面。
- `settings.officialServices*` 文案随 UI 一并删除；页面删除后不得残留未引用的文案。

## 3. i18n 完备性

- `en-US` 是基准表。`zh-CN` 必须覆盖 `en-US` 的全部键；缺失时界面会直接显示 key 字面量。
- 代码中以字面量引用的消息 key（`formatMessage({ id })`、`titleId`/`descriptionId`/
  `searchId` 等字段）必须在 `en-US` 与 `zh-CN` 同时有定义。
- 动态拼接的 key 前缀（以 `.` 结尾，如 `chat.capsule.`）不做静态校验；拼接出的具体 key
  仍需存在于 locale。
- 门禁：`pnpm i18n:check`（`scripts/check-i18n-locales.mjs`），接入 `verify:pre-push` 与
  CI `tests` 工作流。allowlist 只允许登记确有必要的例外，并在脚本里写明原因。
- `ja-JP` / `ko-KR` / `ru-RU` 允许不完整，运行时回退到 `en-US`；本 spec 不要求它们与
  `en-US` 等长。

## 4. E2E 维护

- 依赖已移除登录/退出/升级/奖励菜单入口的账号类 WDIO 用例以 `describe.skip` 退役，并在文件内注明原因与复用本 spec；
  保留源码供上游账号体系回归时参考，不保留可误跑的 `describe`。
- 与账号无关的重挂载场景（`conversation-session-side-pane-late-close`）改用 renderer `window.location.reload()`
  - `waitForWorkspaceApp` + 原任务选择，保留 Electron main / host / CLI 进程与 PTY，不依赖登录菜单。
- `pages/app.page.ts` 等页面对象同步删除已不存在的 `logoutButton` 等账号入口 getter。

## 验收

1. workwin 实机截图：左下角显示 `yazcode 26.6.0`（或当前版本），无“连接使用”。
2. 设置侧栏与设置搜索无“Z.AI 服务”；`officialServices` 深链不再可导航。
3. zh-CN 下设置侧栏、插件页、子智能体页、记忆页无 `settings.*` 字面量；
   `pnpm i18n:check` 通过并列出 `missing 0`。
4. `pnpm typecheck`、`pnpm lint`、`pnpm fmt:check` 通过。
