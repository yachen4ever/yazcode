# Computer Use 运行时（trycua 进程内 / macOS 嵌入宿主）

状态：生效（issue #86）。本文件替代历史引用的 `.agents/specs/computer-use-runtime.md`。

## 目标与所有权

ZCode 的 Computer Use 只有一条原生执行层：`@trycua/cua-driver`（MIT，随包 `0.28.2`）。
本仓 `@zcode/zcode-cua` 只做适配与协议投影，不实现平台逻辑，不缓存窗口、坐标与剪贴板。

| 能力                                             | 唯一所有者                                                                                                                                       | 说明                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| 原生执行器（AX/截屏/键鼠）                       | `@trycua/cua-driver`（通过 `packages/zcode-cua/runtime.js`/`platform.js` 适配）                                                                  | 无注入 client 时 fail-closed                                          |
| node_repl 内的 CUA 运行时装配与每调用代理解析    | `apps/zcode-cli/packages/node-repl-host/src/server.ts`                                                                                           | 每次 `js` 调用持有主线程账本签发的 token                              |
| 每会话 CUA 桥/账本安全外壳                       | `node-repl-host/src/cua-bridge.ts`、`cua-broker.ts`、`call-ledger/*`                                                                             | 会话上下文来自主线程账本，subagent 双重拒绝，目标应用身份由主线程提取 |
| 官方 node_repl 的环境定向注入                    | `apps/zcode-cli/packages/bootstrap/src/app/built-in-node-repl.ts`                                                                                | 仅向官方共享 node_repl MCP server 注入 CUA 领域 env                   |
| 桌面 Windows / macOS 的 spawn env 与 Helper 边界 | `packages/services/src/node.ts`                                                                                                                  | Windows 注入 in-process 哨兵；macOS 保留 Helper 与嵌入宿主            |
| macOS cua-driver 嵌入 daemon 宿主                | `packages/desktop/src/main/desktopCuaDriverHost.ts`                                                                                              | `resources/cua-driver/cua-driver`，仅 darwin                          |
| 随包原生资产暂存/校验                            | `scripts/cua-driver-runtime-assets.mjs`、`packages/desktop/scripts/prepare-agent-node-bundle.mjs`、`packages/desktop/electron-builder.config.js` | 按目标平台/架构暂存并做 PE/版本/声明校验                              |

Windows 上游 `zcodeCuaRuntime` 闭源 Helper 路径保留为**休眠路径**：`hasWindowsComputerUseHelperContract()` 仍为
`prepare:windows-cua-helper` 与 electron-builder `tools/cua-helper` 打包门的唯一判据；本仓 producer `0.6.3`
不声明该契约，因此 Windows 不构建、不打包、不解析 `resources/tools/cua-helper`，也不在启动日志产生
`[stable-cua-transport] Windows CUA helper recipe unavailable`。

## 运行时判定（唯一入口：`captureComputerUseRuntimeFromEnvironment`）

node_repl host 启动时（`main()`）在 serving MCP 之前捕获一次运行时；优先级固定：

1. `ZCODE_CUA_DRIVER_SOCKET` 非空 → `assembleComputerUseRuntimeAsync({ socketPath })`，走 `CuaDriver.connect(socketPath)`（macOS 嵌入宿主 daemon）。
2. `ZCODE_CUA_DRIVER_EMBEDDED=1` 或 `ZCODE_CUA_PERMISSION_BROKER_SOCKET=in-process` → 同进程 `assembleComputerUseRuntimeAsync({})`，走 `CuaDriver.create(undefined)`（same process，无 daemon/socket）。
3. 无上述 env 或仅设置旧的真实 broker socket → 返回 `undefined`，不注册 CUA bridge（fail-closed）。

`captureComputerUseRuntimeFromEnvironment` 为 async；`createNodeReplMcpRuntime` 不再自行按环境同步捕获，
只接受显式 `cuaRuntime`（生产由 `main()` 捕获后传入）。

## 环境契约与注入边界

| 场景                                     | 注入者                                                                   | 官方 node_repl 收到的关键 env                                                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 桌面 Windows（CUA 插件开启）             | `services/node.ts` `resolveSpawnEnv` + `bootstrap/built-in-node-repl.ts` | `ZCODE_CUA_PERMISSION_BROKER_SOCKET=in-process`、`ZCODE_CUA_PLUGIN_AUTHORITY=<随机>`、`ZCODE_CUA_DRIVER_EMBEDDED=1`、`ZCODE_CUA_PLUGIN_ROOT` |
| 桌面 macOS（CUA 插件开启）               | `services/node.ts` + `desktopHostProcess.ts` + `built-in-node-repl.ts`   | `ZCODE_CUA_PERMISSION_BROKER_SOCKET=<mac Helper pipe>`、`ZCODE_CUA_PLUGIN_AUTHORITY`、`ZCODE_CUA_DRIVER_SOCKET=<Main 嵌入宿主 socket>`       |
| 独立 CLI（darwin/win32，未捕获宿主凭据） | `cli/env.ts` 自签 + `built-in-node-repl.ts`                              | `ZCODE_CUA_PERMISSION_BROKER_SOCKET=in-process`、`ZCODE_CUA_PLUGIN_AUTHORITY=<随机>`、win32/linux 另加 `ZCODE_CUA_DRIVER_EMBEDDED=1`         |

边界规则：

- `ZCODE_CUA_DRIVER_SOCKET` 视为能力凭据：入口 sanitize 前捕获进进程内私有快照并从 `process.env` 剔除；
  仅在启动可信共享 `node_repl` host（`ZCODE_CUA_NODE_REPL_HOST=1` 且 plugin id 为官方 computer-use）时由
  `plugin-host-command.ts` 恢复给 node_repl server 模块；其它 MCP/Bash/tool 子进程拿不到。
- `ZCODE_CUA_PERMISSION_BROKER_SOCKET` / `ZCODE_CUA_PLUGIN_AUTHORITY` 沿用既有 sanitize + capture + 定向注入链路。
- node_repl Worker 的 `workerEnvironment()` 额外删除 driver socket / embedded 变量；cell 只拿到本次调用的
  内部 broker socket + 调用 token。
- Windows spawn env 不再产生 `ZCODE_CUA_WIN_HELPER_RECIPE` 或 `ZCODE_CUA_PERMISSION_BROKER_UNAVAILABLE`。

## 事件顺序

```text
桌面 Windows 启动：
Main -> Host(spawn env: in-process sentinel + authority)
  -> Agent CLI sanitize 捕获凭据
  -> bootstrap node_repl MCP config 恢复 sentinel/authority + embedded
  -> node_repl host 主线程捕获 trycua 同进程 runtime
  -> 模型 js cell（Worker）调用 cua bridge（token=本次调用）
  -> 主线程 cua-broker 校验账本/subagent/session
  -> runtime.execute -> CuaDriver.create 原生 SDK（同进程）
  -> 结果返回 Worker；主线程按 _meta 记录 cuaApps

桌面 macOS：
Main 启动 EmbeddedCuaDriverHost -> 得到 driver socket
  -> Host 注入 ZCODE_CUA_DRIVER_SOCKET -> Agent 捕获/剥离 -> node_repl config 带 socket
  -> node_repl 主线程 CuaDriver.connect(socket)（TCC 主体仍是 ZCode.app）
  -> 后续同 Windows（经账本/桥）
```

## 权限、隔离与已知限制

- **权限模型**：Windows 无 TCC，不弹权限授权框，入口门为 `computer-use` 插件开关 + 会话 MCP 准入；
  以当前用户完整性级别运行，受 UIPI 约束（不能控制管理员目标，高完整性目标 fail-closed），不新增提权。
  `ICuaPermissionService.getStatus` 在 win32 返回 `available:false`（无需权限），不再探测/拉起 Windows Helper。
- **Helper 隔离**：Windows 无独立 Helper 进程；原生驱动运行在 node_repl host 主线程，模型 JS 仍在 Worker，
  必须经 `cua-bridge` → 主线程 `cua-broker` 才能触达；保持 V4 账本（逐调用 token、session/workspace 上下文、
  subagent 拒绝、`cuaApps` 记录）。macOS Helper/嵌入 daemon 与 PiP 保持原样。
- **PiP**：`cuaPipSessionEnabled` 继续仅 darwin desktop-local；Windows 操作指示器仍由 turn/tool 事件驱动。
- **已知限制**：trycua 进程内路径没有上游闭源 Helper 的跨进程 controller lease，Windows 多窗口/多 session
  并发 CUA 无互斥（本地单用户可接受，后续需要再单开）；node_repl host 主线程与原生 addon 同属用户权限，
  任何能在该 host 主线程执行的代码均具备 CUA 能力（信任边界记为官方随包 host）。

## 打包与许可门禁

- `node-repl-host/scripts/build.mjs` 与 `prepare-agent-node-bundle.mjs` 按目标 `platform/arch` 暂存
  `@trycua/cua-driver@0.28.2`、`@trycua/cua-driver-<platform>-<arch>`、`@ubjs/core`、`@ubjs/node` 到
  `packages/node-repl-host/dist/mcp/node_modules`；Windows 随包路径为
  `resources/glm/packages/node-repl-host/dist/mcp/node_modules/@trycua/cua-driver-win32-<arch>-msvc/`。
- electron-builder `afterPack` 校验该目录：必要文件存在且非符号链接、原生 `.node`/`.dll` PE machine 与目标
  架构一致、包版本与 producer 声明一致、`node-runtime-NOTICE.md` 哈希与 `third-party/inventory.json`
  台账登记一致，并确认安装包根 `THIRD-PARTY-NOTICES.md` 含对应条目与 MPL-2.0 文本。
- `win.signExts: [".node", ".dll"]` 覆盖这些原生文件，签名改动字节不影响上述校验。
- 许可：`@trycua/cua-driver` MIT；平台原生包 `MIT AND MPL-2.0`（`cua_driver_node_runtime.node` 为 MPL-2.0）；
  `@ubjs/*` MPL-2.0；`@zcode/zcode-cua` Apache-2.0。台账与 `THIRD-PARTY-NOTICES.md` 已有条目，不引入私有凭据。

## 官方插件缓存（seed）

- 官方 `node-repl-host` 缓存 seed 必须原样携带 `dist/mcp/node_modules` 下的 trycua 运行时子树（嵌套在
  `dist` 下，不在顶层 `node_modules` 白名单内）：`official-plugin-definitions.ts` 的 `runtimeSubtrees`
  允许采集该子树，`OFFICIAL_NODE_REPL_HOST_REQUIRED_SEED_PATHS` 校验 SDK 入口齐备；SEA 清单同步收集该子树。
  缺该子树时缓存 server.js 的 `import("@trycua/cua-driver")` 失败，CUA 退化为 unavailable。
- `dist/build-identity.json` 记录 `{cuaHelperBuildId, serverSha256, runtimeSha256}`，必须随 `server.js`
  和暂存运行时资产内容变化；桌面打包在 `stageCuaDriverRuntime` 替换为目标平台资产后重算该文件。
  本仓没有上游闭源 Helper，`cuaHelperBuildId` 为空串，不能仅靠它判断构建身份；否则同版本升级（如
  26.6.0→26.6.1 的 node-repl-host 0.7.1）会命中旧缓存继续加载旧 server.js。

## 验收场景

1. node-repl-host 捕获矩阵：`ZCODE_CUA_DRIVER_SOCKET` → `connect`；`ZCODE_CUA_DRIVER_EMBEDDED=1` / sentinel
   `in-process` → 同进程 `create`；无 env / 旧 broker socket → `undefined`（不注册 bridge）。
2. 桌面 Windows spawn env 在插件开启时只含 in-process sentinel + authority（+ bootstrap 定向 embedded），
   不含 `ZCODE_CUA_WIN_HELPER_RECIPE` / `ZCODE_CUA_PERMISSION_BROKER_UNAVAILABLE`；启动无 helper recipe warn。
3. Windows 打包产物通过 trycua 运行时资产校验（存在、非链接、PE 匹配、版本一致、notice 哈希与台账一致、
   `THIRD-PARTY-NOTICES.md` 覆盖）；不产出 `resources/tools/cua-helper`。
4. workwin 实机：安装新包后能完成一次真实 CUA 动作（打开应用/截屏/点击），无孤儿 helper 进程；
   Windows 权限流按「无 TCC、不弹框」。
5. macOS 嵌入宿主与独立 CLI in-process 仍走同一捕获函数并保持可用（回归由环境矩阵 + fake driver 测试覆盖）。
6. 插件缓存升级回归：旧缓存与当前安装包同为 `node-repl-host@0.7.1` 但缺 `dist/mcp/node_modules` 或
   `build-identity.json` 内容不同时，启动后重新 seed，新缓存含 trycua 运行时且 CUA 真实动作可用。
