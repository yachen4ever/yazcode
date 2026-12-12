# G4 Agent 运行时 —— 重基线到上游 v4.0.0 的特性对照报告

- 对照对象：OURS = main `13c7db62b`；UPSTREAM = zai-org/ZCode v4.0.0 `a4b444514`；基线 U0 `872ad960`（3.14.0）。
- 方法：只读。先读 `docs/specs/`，再读两侧源码；文件分类取自 `out/ours.json` + `out/merge-provenance.json`，冲突块取自 `out/real-v2.json`。冲突块可用 `python3 -I out/feature-reports/G4-hunks.py <路径子串>` 复现。
- 本文「已确认」= 两侧源码/提交可直接对照；「推断」= 由代码结构推出、未运行验证。本次没有执行任何测试，所有「兼容」结论都是静态阅读结论。
- 文件数口径：`LOCAL_DELTA` / `OURS_ONLY` / `conflict>0`（三方合并模拟有冲突块的 LOCAL_DELTA 文件数）。同一文件可能属于多个特性（如 `create-app.ts`、`runtime/types.ts`），因此各特性文件数不能直接相加。
- 路径前缀约定：`cli/` = `apps/zcode-cli/packages/`。

## 总表

| #   | 特性                                          | 裁决                            | 重贴难度           |
| --- | --------------------------------------------- | ------------------------------- | ------------------ |
| 1   | 记忆三态 + 内置 OpenViking 集成               | **KEEP**                        | 低–中              |
| 2   | 连通性探针 / 重试预算 / registry refresh 去重 | **MERGE**                       | 中                 |
| 3   | system 消息归一条件放宽 + 诊断标记            | **KEEP**                        | 低–中              |
| 4   | additionalDirectories 白名单消费（CLI 侧）    | **MERGE**（主体 TAKE-UPSTREAM） | 删除低，补缺口中   |
| 5   | gen-ui P1 CLI/bootstrap 接线                  | **TAKE-UPSTREAM**               | 低                 |
| 6   | 视觉桥接                                      | **KEEP**                        | 中                 |
| 7a  | Codex hooks 兼容                              | **MERGE**                       | 低–中              |
| 7b  | zip 解压挂起修复                              | **KEEP**                        | 低（自动合并干净） |
| 7c  | 补上游 3.15.1 的白拿修复                      | **TAKE-UPSTREAM**               | 无                 |

---

## 1. 特性清单

### (1) 记忆提供方三态 + 内置 OpenViking 集成

- **是什么**：`memoryEnabled: boolean` 换成 `memoryProvider: "disable" | "local" | "openviking"`，三态互斥、不兜底。`openviking` 档位下内置文件记忆层完全不跑，由 OV 承担：hooks（SessionStart / UserPromptSubmit / PreToolUse / Stop）注入、`openviking` MCP server 注册、Stop 时读 rollout 捕获工具轨迹。
- **为什么**：内置记忆只做 `MEMORY.md` 全文注入、没有检索，长会话里既占上下文又逼模型用子代理 grep；OV 提供语义召回。
- **来源**：本仓提交，2026-10-09 起（`feat(memory): 记忆提供方改为 disable/local/openviking 三态`、`feat(memory): 内置 OpenViking 集成运行时与安装服务`），后续 #12/#29/#38/#53/#54/#58/#61/#116 持续修订。上游 v4.0.0 全仓 0 处 `openviking`。
- **实现方式（关键事实）**：CLI 侧**没有任何 OV 专属代码**。集成完全靠写用户配置文件 `~/.yazcode/cli/config.json`（`mcp.servers.openviking` + `hooks.enabled/events`），由上游既有的用户配置装载链消费。代码全部在 `packages/services`。
- **文件数**：LOCAL_DELTA 15（其中 conflict>0 = 14）/ OURS_ONLY 85（`vendor/openviking` 68 + services/scripts/specs 17）。

### (2) 连通性探针 / 重试预算 / registry refresh 去重

- **是什么**：四件事。① `ModelRetryBudget.Single`，探测请求失败不重试；② 探测专属 10s 上限 `CONNECTIVITY_PROBE_TIMEOUT_MS`；③ registry refresh 前缀段去重（`accountConfigPushed` 参数 + `registry-refresh-freshness` epoch 自证）；④ 无活跃会话时探测 app 按工作区缓存 60s。
- **为什么**：连接被拒这类失败在物理层毫秒级返回，默认 10 次重试 + 2s→60s 退避会把即时拒绝拖到 40s 以上；黑洞 URL 撞 60s 共用超时；每次探测都冷启一个 app 再拆掉。
- **来源**：本仓提交（issue #12 → 26.5.7，26.5.8，#29 → 26.5.9）。spec：`docs/specs/probe-registry-refresh-dedup.md`。
- **文件数**：LOCAL_DELTA 10（conflict>0 = 8）/ OURS_ONLY 4。

### (3) system 消息归一条件放宽 + 归一化诊断标记

- **是什么**：`toAiSdkMessages` 的归一条件从「仅 openai-compatible」放宽为「非 anthropic 全归一」；归一函数扩展为把中段 system 前移；runner 在首次尝试时对「归一后仍有非开头 system」打 `model.system_not_normalized` 警告。
- **为什么**：vLLM/Qwen 严格 chat template 拒绝中段 system（400 "System message must be at the beginning"），而 ZCode 会在首个 user 之后追加 system。
- **来源**：本仓提交 `b623546ad`、`c1950ca8c`、`e0909f0c7`（2026-10-15～17）。
- **文件数**：LOCAL_DELTA 5（conflict>0 = 2）/ OURS_ONLY 1。

### (4) additionalDirectories 白名单消费（CLI 侧）

- **是什么**：Host 经协议三通道（session create / resume / V4 冷恢复）下发附加目录；CLI 只把它接进 skills / commands / subagents 发现与 env-info 展示，明确不接 config / AGENTS / MCP / hooks / plugins / memory / permissions。来源标注 `namespace = basename(目录)`，子代理 profile 名加 `<namespace>:<name>` 前缀，project 级 `permissionMode` 剥离照常生效。
- **为什么**：多目录项目（一个项目多个 root）里，附加 root 的技能/命令/子代理要可用，但不能借附加目录把项目级配置带进来。
- **来源**：本仓提交 `c0c48e26c`、`8a2423341`（2026-10-25）。spec：`docs/specs/multi-root-projects.md`（参考实现是 ZCodium v1.17.0）。
- **文件数**：CLI 侧 LOCAL_DELTA 26（conflict>0 = 16）/ OURS_ONLY 6；宿主侧（services 项目实体，主要归 G5）LOCAL_DELTA 10（conflict>0 = 6）/ OURS_ONLY 13。

### (5) gen-ui P1 CLI/bootstrap 接线

- **是什么**：产出链——Host 经 `ZCODE_GEN_UI_OUTPUT_ROOT` 下发输出根，CLI 在 desktop surface 下派生会话输出目录并在上下文里声明；visualize 技能按 loading-boundary 只在 stdio 协议入口加载（`visualize-skill-gate`）。
- **为什么**：会话内联可视化（`::visualize` 引用 → 渲染）的产出侧。
- **来源**：本仓提交 `f25e0c710`（2026-10-18），**是上游 gen-ui 系统的裁剪回移**（spec 自述「上游 zai-org v3.15.1 → ZCodium #43」）。
- **文件数**：LOCAL_DELTA 16（conflict>0 = 11）/ OURS_ONLY 1（`packages/shared/src/gen-ui/fileProtocol.ts`）；另有 29 个文件是未改动的上游 blob（visualize-plugin 26 个 + 3 个 helper）。

### (6) 视觉桥接

- **是什么**：主模型拒绝多模态请求时（错误文本命中拒绝特征），把消息里的 image block 交给用户配置的 fallback 视觉模型转成文字描述，替换后重试一次；命中后把主模型记入「无视觉」缓存，后续直接桥接不再试错。
- **为什么**：公司 openai 兼容网关上的纯文本模型遇到贴图直接 400（"xxx is not a multimodal model"），turn 直接失败，而网关 `/models` 不返回模态元数据，只能失败驱动。
- **来源**：本仓提交，2026-10-12（`32d6ff59a` … `82ac6d888`）。spec：`docs/specs/vision-fallback.md`。
- **文件数**：LOCAL_DELTA 13（conflict>0 = 8）/ OURS_ONLY 9。

### (7) 其它

- **7a Codex hooks 兼容**：Codex 插件把 hooks 放在插件根 `hooks.json`，上游只探测 `hooks/hooks.json`。来源 ZCodium #29（`277b47677`，2026-10-07）。LOCAL_DELTA 1（conflict>0 = 3 块）/ OURS_ONLY 1（测试）。
- **7b zip 解压挂起修复**：yauzl 的 fd 流式读取路径解压部分 deflate 条目会永久挂起（GitHub zipball 易命中），改为 `yauzl.fromBuffer` 内存解压。同出 `277b47677`。LOCAL_DELTA 1（`zip-source.ts`，冲突 0）/ OURS_ONLY 1（测试）。
- **7c 补上游 3.15.1 白拿修复**：事件驻留瘦身、tool-plan-adapter 识别 Claude 子代理标记、TUI smoke 剥终端控制序列。来源 `db0737079`（2026-10-11）。LOCAL_DELTA 5（conflict>0 = 2）/ OURS_ONLY 2 / 与 v4 逐字节相同 1。

---

## 2. 上游 v4.0.0 现状

### (1) OV —— 三个挂接点在 v4 下的落点

**挂接点 A：MCP proxy 注册。** 本仓写的是用户配置文件条目（`openvikingService.ts:120 mergeCliConfig` → `mcp.servers.openviking = {command: process.execPath, args: [<root>/zcode/servers/mcp-proxy.mjs], env: {ELECTRON_RUN_AS_NODE, OPENVIKING_INTEGRATION_ID, OPENVIKING_HOOK_SOURCE}}`）。v4 的装载链：

| 环节 | v4 位置                                                                                                                                                              | 对 OV 的影响                                                                                                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 装载 | `cli/adapters/src/mcp/config-loader.ts:56-209` `createMcpConfigurationLoader.load()`                                                                                 | 用户配置文件的 server 标成 `source: {kind:"user"}`（L82-86）；项目文件标 `workspace` 并过 `normalizeProjectMcpServer` |
| 监听 | `cli/adapters/src/mcp/config-source.ts:47-171` `createDynamicMcpConfigSource` / `createConfigView`                                                                   | 配置文件变为**被监听的动态源**，变更后发布新快照（L123-134）                                                          |
| 整形 | `cli/bootstrap/src/app/dynamic-mcp-config.ts:19-81` `createAppMcpConfigurationSource` → `cli/bootstrap/src/mcp-config.ts:217-240` `resolveEffectiveMcpConfiguration` | 合并序 `pluginServers → explicit ?? 磁盘 → builtIn`，与 3.14 相同                                                     |
| 冻结 | `cli/bootstrap/src/app/runtime-config.ts:86-101, 142`                                                                                                                | 只有 `workspace` 来源进 `untrustedProjectMcpServers`（L89-101）                                                       |
| 拉起 | `cli/adapters/src/mcp/index.ts:2311-2345` `createTransport`                                                                                                          | env 合并 `{...buildMcpStdioEnv(...), ...config.env}`，`config.env` 里的 `ELECTRON_RUN_AS_NODE` 保留                   |

- **已确认**：OV 的 server 来自用户配置文件 → `source: "user"` → 不进待信任集合 → 自动连接。v4 新增的信任机制（`createWorkspaceMcpTrust`、`workspace-mcp-trust/`、`workspace-plugin-trust/`、声明摘要）只作用于 workspace 来源的 server 与项目目录插件，**不影响**一个写在用户配置里的 vendored 本地 MCP server。
- **已确认**：配置 schema 未变。`cli/adapters/src/config/schema.ts` 的 `mcpSchema`（L114-116）与 `hooksSchema`（L275-293）和 3.14 一致，7 个 hook 事件名一致；`{command,args,env}` 无 `type` 的写法仍由 `normalizeMcpServerConfigInput` 归一。
- **已确认**：MCP SDK 两侧都是 `@modelcontextprotocol/sdk@1.29.0`（两侧 `pnpm-lock.yaml`），协议协商不变；vendored proxy 默认协议版本 `2025-06-18` 并透传协商结果（`vendor/openviking/zcode/lib/mcp-proxy-core.mjs:13,369-370`）。
- **已确认（既有行为，非重基线引入）**：Host 在 session/create 传了非空 `mcpServers` 时，显式列表**整体替换**磁盘 server（v4 `config-loader.ts:167` `servers = {...pluginServers, ...(options.explicitServers ?? servers)}`；本仓 3.14 是 `options.runtimeConfig?.mcp?.servers ?? configResult.config.mcp.servers`，`runtime-config.ts:97`）。所以「用户在设置页配了 ≥1 个 MCP」与「OV MCP 可用」在两个版本里都互斥。v4 文档 `docs/mcp-config-compat-diagnostics.md` 也把这两条链路分开描述。这是 OV 集成现存的缺口。
- **推断**：因为 v4 的 MCP 配置变成被监听的源，OV `install()`/`uninstall()`/`reconcileStartup()` 改写配置文件后，**已打开的会话**会跟随（3.14 下必须新开会话）。需实测。
- **附带**：v4 新增 `cli/adapters/src/mcp/node-fallback.ts`（`node`/`npm`/`npx` shim，把 Electron 当 node 用），只在 stdio MCP 子进程的 PATH 末尾追加（`index.ts:2329-2332`）。OV 现在用 `process.execPath` + `ELECTRON_RUN_AS_NODE` 自己解决了同一问题，不需要改。

**挂接点 B：hooks 注入。** 本仓写的是用户配置文件的 `hooks.enabled = true` + `hooks.events`（`hookCommands.ts:76 renderHooks`，命令前缀带 `OPENVIKING_INTEGRATION_ID/VERSION`、`OPENVIKING_HOOK_SOURCE`、`OPENVIKING_TRANSCRIPT_ROOT`）。

- **已确认：v4 仍在 bootstrap 的 `runtime-config.ts` 快照 hooks**。`resolveAppRuntimeConfig` 的 `hooks: mergeRuntimeHooks(options.runtimeConfig?.hooks ? withHookConfigSource(..., {kind:"internal"}) : configResult.config.hooks, input.pluginHooks)`（v4 L143-148）与本仓 L163-168 逐字相同。v4 全仓没有动态 hooks 配置源；hooks 与 3.14 一样在 app 创建时冻结，OV 的 hooks 变更仍只对新会话生效。
- **已确认**：用户配置 hooks 在 `cli/adapters/src/config/config-factory.ts:250-259`（`assembleConfig` 第 2 步）标 `{kind:"user", path}`；hooks 运行时不按 source 类型拦截用户 hooks（`cli/core/src/hooks/configured-runner.ts:68` 只用于展示元数据）。v4 的 Hook Trust 只管项目级 hooks（`config-project.adapter` 的 `config_project_hooks_pending_trust`）。
- **已确认：hook 载荷与输出契约未变**。`cli/contracts/src/hooks/index.ts` 相对 3.14 只多了 `onError`（L28-42）和 SessionStart `source` 多一个 `"fork"`（L130-144）；`cli/core/src/hooks/configured-runner-input.ts` 两侧逐字节相同。vendored host 读的字段（`prompt`、`session_id`/`sessionId`、`tool_name`/`toolName`、`tool_input`、`responseText`/`responsePreview`）与输出信封（`hookSpecificOutput.additionalContext`、`permissionDecision: deny`）都在 v4 契约内。
- **已确认（行为差异）**：v4 改了 SessionStart 结果的落地方式——`cli/core/src/runtime/methods/hooks.ts` 新增 `stageSessionStartContext` / `commitPendingSessionStartContext`：结果先进待写槽，写库后才进历史；**与历史里最近一份 SessionStart 上下文逐字相同时丢弃**（注释：「常驻池空闲释放后每次重开都会运行 resume，输出不变的 hook 若每次都写，上下文会持续累积」）。
- **推断**：OV 的 SessionStart 注入在 v4 下仍生效；重开会话时若内容与上次相同则不再重复写入，但历史里那份仍在，模型仍可见。需实测「重开/resume 后 OV 上下文仍在」。
- **已确认：命令执行环境未变**。`hookCommandSchema`（`type:"command"`、`command`、`timeout`）不变；内联 env 赋值是命令字符串的一部分，不受子进程 env 洗涤影响。注意 hooks.json 模板的命令是 `node …/hook.mjs`，依赖 PATH 上有 node，这是本仓现状，v4 未改善也未恶化。

**挂接点 C：`configPointsAt` 启动对账。** `openvikingService.ts:157 configPointsAt` 读同一份配置文件的 JSON 文本，校验 hooks 段含包内路径、`OPENVIKING_INTEGRATION_VERSION` 一致、`OPENVIKING_TRANSCRIPT_ROOT` 等于当前数据根、`mcp.servers.openviking.args[0]` 等于包内 proxy 路径。

- **已确认**：这是纯文件契约，不挂任何上游代码。依赖三件事，v4 都没变：① 文件位置（`cli/adapters/src/config/file-config.adapter.ts:63` `DEFAULT_BASE_DIR`；v4 是 `~/.zcode/cli`，本仓改成 `~/.yazcode/cli`，属 G1 改名）；② JSON 形状（见上）；③ 路径分隔符与数组形态。
- **已确认（结构变化）**：v4 给用户配置文件的全部写入点加了文件锁并锁内重读——`file-config.adapter.ts:195-212` `migrateVisualizeDefaultOffInFileConfig`、`updateUiLocaleInFileConfig`、`updatePluginEnabled` 都包在 `withFileLock(resolvedPath, …)` 里（`packages/shared/src/node/privateFilePersistence.ts:139`，3.18.0 引入）。其中 `migrateVisualizeDefaultOffInFileConfig` 在每次 `createConfigWithPluginMigrations`（即每次建会话）时可能重写该文件。本仓 OV 的 `writeJsonFile`（`openvikingService.ts:104-107`）是**无锁的整文件 `writeFileSync`**。
- **已确认**：v4 的重写是「读整份 JSON → 只改 `plugins.enabledPlugins` → 原子写」，OV 的 hooks/mcp 段会被保留。

** transcripts 依赖。** vendored `decode.mjs` 读 `{数据根}/cli/rollout/model-io-<sid>.jsonl`。

- **已确认**：`cli/adapters/src/model/runner-debug.ts` 两侧除数据根改名外**逐字节相同**（文件名 L484、目录 L590、bounded 写入与 `MAX_ROLLOUT_*` 常量全同）。vendored `decode.mjs` 的文档注释明确按「messages 可能是整段、尾部或仅新增」的 bounded 格式设计。
- **已确认**：v4 新增 `modelIoFullRetentionEnabled`（默认 false，`cli/adapters/src/model/runner.ts:129`）只是多了一条用户显式开启的全量保留分支，默认路径不变。
- **推断（风险）**：v4 新增「彻底删除会话数据」（`cli/adapters/src/storage/session-data-files/CONTRACT.md`，会删 `cli/{debug,rollout}/model-io-<sid>.jsonl`）。用户删会话数据后 OV 已捕获的记忆不受影响，但与「Stop 捕获依赖 rollout 存在」无冲突。

**CLI 侧三态接线。**

- **已确认**：CLI **不读** `memory.provider` 做任何判断（全 `apps/zcode-cli` 只有 `server-operations.ts:148,3247,3265,3362-3366,3431` 出现 `memoryProvider`）。三态在 CLI 侧完全靠既有的 `memory.enabled` 布尔生效：`cli/core/src/runtime/helpers/project-memory.ts:9` `if (!memory?.enabled || memory.use === false || !memory.cliStorageRoot) return undefined`。v4 该函数相同，新增的 `project-memory-dream.ts`、`subagent/persistent-memory.ts` 也都走同一开关。
- **已确认**：v4 的 `memoryEnabled` 布尔在协议里仍是 `z.boolean().default(false)`（`packages/shared/src/zcode-protocol/index.ts:2218`），且新增了消费方——会话遥测（`cli/bootstrap/src/zcode-protocol-v4/conversation-telemetry-facts.ts:180-187`、`v4-gateway.ts:953,963,2787-2793`）与 `v4-bridge.ts:1845 getSessionMemoryEnabled`。
- **已确认**：`openvikingConnection` 字段在下发偏好里（`zcode-protocol/index.ts:1719`）但 CLI 侧 0 处读取。

### (2) 探针 / 重试预算 / 去重

| 本仓能力                             | v4 对应                                                                                                                                                                                                                                                                                          | 结论                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| `ModelRetryBudget.Single = "single"` | `ModelRetryBudget.SingleAttempt = "single-attempt"`（`cli/contracts/src/model/index.ts:47-51`）；`cli/adapters/src/model/retry-budget.ts:24-38` `isSingleAttemptRetryBudget` / `resolveRetryOptionsForBudget`                                                                                    | 上游已有等价机制，名字与值不同 |
| 探测走 Single                        | v4 `testModelConnectivity`（`cli/core/src/runtime/methods/workspace-generate-text.ts:53-106`）**不设任何预算**，走默认重试                                                                                                                                                                       | 上游没有                       |
| 探测 10s 上限                        | v4 仍用共用的 `WORKSPACE_GENERATE_TEXT_TIMEOUT_MS = 60_000`（L25, L76）                                                                                                                                                                                                                          | 上游没有                       |
| 输出预算 1 token                     | v4 改成 `min(512, 模型上限)`（L26, L61-67），注释：「1 Token 会被部分上游的输出下限校验拒绝」                                                                                                                                                                                                    | 上游改了，且有理由             |
| refresh 去重                         | v4 `testProviderModelConnectivity`（`cli/bootstrap/src/zcode-protocol/workspace-model-runtime.ts:46-76`）仍是**无条件** `refreshProviderRegistry("provider-connectivity")`；`zcodeProviderTestModelConnectivityParamsSchema` 只有 `workspace`/`selection`（`zcode-protocol/index.ts:2663-2668`） | 上游没有                       |
| 探测 app 缓存                        | v4 仍是每次 `createWorkspaceZCodeApp` + `finally app.close()`                                                                                                                                                                                                                                    | 上游没有                       |

**已确认（结构变化，直接影响重贴方式）**：

- v4 的 `createRuntimeModel` 多了两个参数：`scope?: "session" | "workspace"` 与 `retryBudget?: ModelRetryBudget`（`cli/core/src/runtime/methods/runtime-model.ts:21-53`）。`retryBudget` 的注释：「覆盖按 taskType 解析的重试预算，只绑定到本次创建的句柄」。
- v4 把 `withRuntimeInvocationLayer` 改成 `withOutermostRuntimeLayer`（L66-92, L113-146），上下文合并是 `{...current, ...resolveLayer(), [RUNTIME_LAYER_APPLIED]: true}`——**runtime 层压过调用层**，注释写明「runtime 层压过调用层这一条不变」。本仓在 3.14 上做的修正恰好相反：让调用层（外层 `runWith` 携带的 Single）优先于 taskType 预算（`runtime-model.ts:42-56`）。两者语义冲突，本仓这处改动**不能原样重贴**。
- v4 宿主侧 `syncAccountProviderConfigToClient` / `ensureAccountProviderConfigSynced` 返回 `Promise<void>`（`packages/services/src/zcode-agent/zcodeAgentService.ts:2015`），本仓改成了 `{pushed: boolean}`。
- v4 新增 `packages/services/src/model-provider/providerSettingsConnectivity.ts`（`createProviderSettingsConnectivityTester`），探测入口多了一层包装，但不带超时。

### (3) system 消息归一

- **已确认**：v4 的 `cli/adapters/src/model/system-message-compat.ts` 与 U0 **逐字节相同**（`git diff 872ad960 a4b444514` 无输出），只合并开头连续 system，不处理中段 system。
- **已确认**：v4 `transform.ts:49-52` 仍是 `providerKind === "openai-compatible" ? normalize… : messages`。
- **已确认**：v4 没有 `findMisplacedSystemPositions`，runner 里没有 `model.system_not_normalized`。
- 上游 v4 在别处加强了「中段 system」的处理（`midConversationSystem`、`shouldUseMidConversationSystem`、`anthropic-mid-conversation-system-wire`），但那是 Anthropic 协议下把 system 放中段做 cache boundary，方向相反，不覆盖本仓要解决的 openai 系严格模板问题。

### (4) additionalDirectories

**结论：上游 v4 原生实现了同一件事，而且是本仓实现的源头。** 本仓 spec 写的参考实现 ZCodium v1.17.0 本身就是上游虚拟项目设计的移植；v4 带着完整设计决策与实现。

上游设计记录：`docs/superpowers/specs/2026-09-09-virtual-project-design.md` §3.2 裁决 B1–B18（L105-141）、§4.3（L439-456）、§4.3.2 验收（L545-559）。

| 维度                                       | 本仓 main                                                                              | 上游 v4.0.0                                                                                                                                                                                    | 证据                                                                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| skills 发现                                | 每附加目录加 `.zcode/skills` + `.agents/skills`，`namespace = basename`                | 同                                                                                                                                                                                             | v4 `cli/adapters/src/skills/roots.ts:57-67`；另有实时目录 `skills/catalog.ts:50,175,228,299`                                 |
| commands 发现                              | 每附加目录加 `.zcode/commands` + `.agents/commands`，`name` 不变 + `namespace` 元数据  | 同样加根，但命令**改名**为 `<namespace 小写>/<name>`                                                                                                                                           | v4 `cli/adapters/src/commands/roots.ts:57-67`、`commands/index.ts:217`                                                       |
| subagents 发现                             | 每附加目录加 `.zcode/agents`，profile 名 `<namespace>:<name>`                          | 同样加根，profile 名 `<namespace>/<name>`                                                                                                                                                      | v4 `cli/bootstrap/src/subagents.ts:55-68`、`runtime-subagents/index.ts:12-28`                                                |
| skill 限定名                               | `qualifiedName = "<namespace>:<name>"`                                                 | `qualifiedName = "<namespace>/<name>"`                                                                                                                                                         | v4 `cli/adapters/src/skills/index.ts:200`                                                                                    |
| permissionMode 剥离                        | 解析器对 `source === "project"` 置 undefined + bootstrap `sanitizeProjectAgentProfile` | 解析器同一条规则（已移到 shared）                                                                                                                                                              | v4 `packages/shared/src/subagent-profile-parser.ts:65`                                                                       |
| 信任边界                                   | 白名单：只进 skills/commands/subagents + env-info                                      | 同样边界，且是成文裁决：B3 AGENTS.md、B6 MCP、B7 settings、B8 hooks、B9 plugins、B10 permissions、B11 memory 全部「只读 session 绑定目录链」；B14「保留 CLI 按 workingDirectory 的配置消费链」 | spec L125-141、L453「不变：AGENTS.md、config(settings/mcp/hooks/plugins)、memory、permissions 仍只按 workingDirectory 解析」 |
| env-info                                   | 经 `ContextSourcePort` 传入                                                            | 由 runtime config 直接给 context builder，另有 added/removed 增量公告                                                                                                                          | v4 `cli/core/src/context/builder.ts:126-130`、`sections/env-info.ts:19-21,249-251`、`methods/context-refresh.ts:225-262`     |
| 协议三通道                                 | create / resume / V4 subscribe，`max 256`                                              | 同形，另加 v4 `createSession` 命令、runtime preferences、cron/off-peak                                                                                                                         | v4 `zcode-protocol/index.ts:2033,2061,2208`、`zcode-protocol-v4/command.ts:94`、`transport.ts:462`                           |
| `AgentRuntimeConfig.additionalDirectories` | 本仓新增字段，注释「白名单接线」                                                       | 上游已有同名字段                                                                                                                                                                               | v4 `cli/core/src/runtime/types.ts:277-278`                                                                                   |

- **已确认（上游已知缺口）**：v4 桌面本地会话的 subagent 来自 **Host 快照**（`cli/bootstrap/src/app/create-app.ts:261-271`：`hostSubagentSnapshot ? subagentProfilesFromSnapshot(...) : await loadZCodeAgentProfiles({..., additionalDirectories})`），而 Host 快照只读 `<workspace>/.zcode/agents`（`packages/services/src/subagents/subagentRuntimeConfig.ts:200`）。上游自己的 issue 记录了这一点，状态 `needs-triage`：`docs/issues/subagent-runtime-config-legacy/01-host-snapshot-drops-additional-directories.md`——「用户放在附加目录里的自定义 subagent，在桌面本地会话中不可用」。skills 与 commands 不受影响（走 CLI 的 `dynamic-skill-catalog.ts:40` 与 `custom-commands.ts:25,104`）。
- **已确认**：本仓 main 的桌面路径是 CLI `loadZCodeAgentProfiles({additionalDirectories})`（`create-app.ts:211-217`），附加目录的子代理**可用**。直接 TAKE-UPSTREAM 会让这一项回归。
- **已确认**：`cli/adapters/src/context/index.ts` 的 v4 版本不再接收附加目录参数（`detectEnvInfo` 改成 `resolveEnvironment`，新增 `isGitRepository`）。本仓对 `context-source.port.ts` 的扩展在 v4 下无对应消费方。

### (5) gen-ui P1

**结论：上游 v4 原生有完整 gen-ui 系统，本仓 P1 的 CLI/bootstrap 部分是它的子集。**

| 本仓挂接点                                                                                                      | v4 对应                                                                                                                                                       | 状态                                                   |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `runtime-config.ts` `genUiOutputRoot: (options.env ?? process.env)[GEN_UI_OUTPUT_ROOT_ENV]`                     | 同一行（v4 L106；本仓 L122）                                                                                                                                  | 逐字相同                                               |
| `cli/core/src/runtime/helpers/gen-ui-output.ts`                                                                 | v4 同文件，多了 fork 子会话参数                                                                                                                               | 本仓是未改动的上游 blob                                |
| `cli/bootstrap/src/app/visualize-skill-gate.ts`                                                                 | v4 同文件                                                                                                                                                     | 与 v4 逐字节相同                                       |
| `cli/bootstrap/src/app/startup-marks.ts`                                                                        | v4 同文件                                                                                                                                                     | 本仓是未改动的上游 blob                                |
| `cli/bootstrap/src/skills.ts`、`skill-reference-catalog.ts`、`workspace-model-runtime.ts` 的 `includeVisualize` | 同                                                                                                                                                            | 同                                                     |
| `apps/zcode-cli/packages/visualize-plugin/**`（26 文件，0.1.0）                                                 | v4 0.1.2                                                                                                                                                      | 本仓全是未改动的上游 blob（`UPSTREAM_BLOB`/`SAME_V4`） |
| `cli/core/src/context/sections/desktop.ts`                                                                      | v4 重写：正文改由环境公告发送（`meta_user`/`dynamic`），Gen UI 目录「列在环境里」                                                                             | 上游演进                                               |
| —                                                                                                               | v4 新增：visualize 插件未启用时清空 `genUiOutputRoot`（`create-app.ts:453-458`）；实时技能目录里按 `includeVisualize` 排除（`dynamic-skill-catalog.ts:54`）   | 上游更完整                                             |
| `official-plugin-definitions.ts` visualize `defaultEnabled: true`（本仓 L153）                                  | v4 `defaultEnabled: false`（L148），注释「交互视图默认关闭，避免默认注入固定上下文；旧开关由配置迁移关闭一次」；配套 `migrateVisualizeDefaultOffInFileConfig` | **产品决策不同**                                       |

### (6) 视觉桥接

- **已确认**：v4 全仓 0 处 `visionFallback` / `vision-bridge` / `VisionBridge` / `NoVisionModel` / `noVision`。
- **已确认**：v4 对「模型不支持图片」的处理是**元数据驱动的省略**，不是桥接：`cli/contracts/src/model/media-policy.ts:36-43` `getUnsupportedModelInputMediaKind`，命中后替换为「[Media omitted from provider request because the selected model does not support image input.]」。前提是 provider 配置声明了 `inputFormat.supportsImage`——而本仓 spec 的出发点正是网关不提供模态元数据。
- **已确认（编排点仍可包）**：v4 的 `runModelTextRequest`（`cli/core/src/runtime/methods/model.ts`）内部改动很大（+206/-16：provider tool rounds、block index、text blocks、`using statusSink`、`recordRequestContextComposition`），但函数对外形状没变（`(this, options: RunModelTextRequestOptions) => Promise<RuntimeModelTextResult>`）。本仓的做法是把原函数体改名为 `runModelTextRequestAttempt`、外面套一层 try/catch 重试包装（纯新增 +138/-1），仍然可组合。
- **已确认（依赖 G3）**：`vision-bridge-port.ts` 读 `provider.config.api.allowInsecureTls` 与 `tlsCaPath`，这两个字段在 v4 **不存在**（`apps/zcode-cli`、`packages/provider`、`packages/shared` 三处 0 命中），是本仓 `provider-tls-options.md`（G3）新增的。`ProviderRegistryModelSource.getProvider(providerId)` 签名在 v4 未变（`cli/bootstrap/src/app/provider-registry-model-runtime.ts:15-17`）。

### (7) 其它

**7a Codex hooks**

- **已确认**：v4 `cli/adapters/src/plugins/hook-sources.ts:33-50` 仍只读 `hooks/hooks.json`，没有根 `hooks.json` 回退。
- **已确认**：v4 把 `listPluginHookSources` 改成了**异步**，文件存在性判断改为 `input.loaded.materials?.fileExists(path) ?? fileExistsAsync(path)`，读取改为 `materials.json(path)`（插件 materials 抽象）。
- **已确认**：v4 的 `PLUGIN_STANDARD_ENTRY_NAMES` 已经列了 `"hooks.json"` 和 `".codex-plugin"`（`cli/adapters/src/plugins/helpers.ts:161-172`）——materials 读取器会把根 `hooks.json` 当标准条目预读，但 loader 不消费。上游只做了一半。
- **已确认（新增的耦合）**：v4 新增项目目录插件的声明摘要 `computeWorkspacePluginDeclarationDigest`（`cli/adapters/src/plugins/workspace-plugin-declaration/index.ts:49-79`），摘要覆盖 manifest、`hooks/hooks.json`、`.mcp.json` 及 manifest 引用的路径。若只给 loader 加根 `hooks.json` 回退而不改摘要，项目目录里的 Codex 布局插件的 hook 文件将**不在信任摘要覆盖范围内**——用户信任后，该文件被改写不会使信任失效。

**7b zip 解压**

- **已确认**：v4 `zip-source.ts` 相对 U0 只加了下载失败一次性重试（+36/-12），仍是 `yauzl.open(path, …)` 的 fd 路径（v4 L360-362）。挂起修复不在上游。
- **已确认**：本仓 `zip-source.ts` 的 LOCAL_DELTA 22 行，三方合并 0 冲突。`adapters/package.json` 里 `yauzl ^3.3.0 → ^3.4.0` 不是修复的一部分（本仓注释：「yauzl（3.3.0/3.4.0 均验证）」）。

**7c 3.15.1 白拿修复**

- **已确认**：三项全部在 v4，差异只有注释措辞：
  - `cli/contracts/src/events/in-memory-session-event-store.ts`、`session-event-retention.ts`：与 v4 的 diff 只有注释；
  - `packages/shared/src/tool-plan-adapter.ts`：v4 已识别 `_meta.claudeCode.parentToolUseId`，本仓只多一段注释；
  - `scripts/zcode-distribution-smoke.mjs`：与 v4 **逐字节相同**（`SAME_V4`）；
  - `session-mapper.ts`：两侧都按 `messageCount` 映射（冲突块 #84 两侧代码相同、注释不同）。

**横切：CLI 测试框架整体换了**

- **已确认**：v4 四个 CLI 包的测试脚本都是 `vitest tests`（`adapters`/`core`/`contracts`/`bootstrap` 的 `package.json`），测试放在各包 `tests/`（adapters 219 个文件、bootstrap 288 个）；根 `apps/zcode-cli/vitest.config.ts` 只 include `**/*.test.ts`。本仓是 `node --import tsx --test`，测试与源码同目录（`src/**/*.test.ts`、`core/test/`、根 `tests/*.test.mjs`）。
- 影响：所有要 KEEP 的本仓 CLI 测试（node:test 风格）都要改写成 vitest 并挪到 `tests/`，否则不会被执行。

---

## 3. 裁决建议

### (1) KEEP

上游没有 OV。重贴时 CLI 侧**零代码改动**，只需要把 services 侧整目录搬过去并在装配点重新注册。

重贴挂接点：

| 挂接点      | 文件 : 函数                                                                                                                                                       | v4 下的变化                                                                      |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 服务注册    | `packages/services/src/node.ts` `createLocalServices`：`createOpenVikingService({connectionSettings})`（本仓 L2462）+ `.register(IOpenVikingService, …)`（L2634） | 函数仍在（v4 L1257），注册链位置变                                               |
| 启动对账    | `packages/services/src/node.ts` L2708 `void openVikingService.reconcileStartup()`                                                                                 | 挂在 `createLocalServices` 返回前，不变                                          |
| 三态下发    | `packages/services/src/node.ts` L2277、`packages/desktop/src/host/remoteWorkspaceServiceCollection.ts` L271-274                                                   | v4 对应位置是 `memoryEnabled: settings.memoryEnabled === true`（`node.ts:2667`） |
| 通道与导出  | `packages/shared/src/channels.ts` `ServiceChannels.OpenViking`；`packages/services/src/accessor.ts`、`index.ts`；`packages/client/src/remoteServiceAccess.ts`     | 全是加行，冲突为并列的 import/export 列表                                        |
| 设置 schema | `packages/shared/src/validationAppSettings.ts` `memoryProviderSchema` / `openvikingConnectionSchema`；`validation.ts`；`protocol.ts`                              | v4 仍是 `memoryEnabled: z.boolean()`（L591, L711）                               |
| 打包        | `packages/desktop/electron-builder.config.js` extraResources `{from: vendor/openviking, to: "openviking"}`                                                        | 单点；`resolvePackagedRuntimeRoot()` 读 `process.resourcesPath`，不挂上游代码    |

重贴时必须做的适配（3 项）：

1. **配置文件写入改走 `withFileLock`**：`mergeCliConfig` / `removeIntegrationFromCliConfig` / `configPointsAt` / `readInstalledMcpServer` 改成「锁内读—改—原子写」，与 v4 的写入点同一约定。
2. **三态在 CLI 线上沿用上游布尔**（建议，见裁定 A5）：Host 下发 `memoryEnabled: settings.memoryProvider === "local"`，不下发 `memoryProvider`/`openvikingConnection`。这样 `server-operations.ts`、`server-types.ts`、协议 schema 三处 rename 都不用重贴。
3. **数据根改名随 G1**：`cliConfigPath()`（`openvikingService.ts:41`）、`resolveTranscriptRoot()`（`hookCommands.ts:64`）、vendored `host.mjs` 的 `locate()` 回退顺序、`runner-debug.ts:590` 都依赖 `.yazcode`。

难度：低–中。冲突 14 个文件基本都是并列加行；唯一需要判断的是 `node.ts`（17 块）和 i18n。

### (2) MERGE

合并内容：

- **TAKE-UPSTREAM**：`ModelRetryBudget.SingleAttempt`（弃本仓 `Single`）、`retry-budget.ts` 的 `isSingleAttemptRetryBudget` / `resolveRetryOptionsForBudget`（弃本仓 `isSingleAttemptBudget` 与「undefined 防御」）、输出预算 `min(512, 模型上限)`（弃本仓 1 token）。
- **KEEP 并改挂法**：
  - 探测的 10s 上限 `CONNECTIVITY_PROBE_TIMEOUT_MS`——原样重贴到 v4 的 `testModelConnectivity`（冲突块 #108）。
  - 探测的单次尝试——**不要**重贴 `runWithModelInvocationContext({modelRetryBudget: Single})`，也不要重贴 `runtime-model.ts` 里「调用层预算优先」的改动；改用 v4 的入口 `createRuntimeModel(this, {selection, scope: "workspace", retryBudget: ModelRetryBudget.SingleAttempt})`。
  - `registry-refresh-freshness.ts`（OURS_ONLY，原样保留）+ `zcode-protocol-entrypoint.ts` 里 `markRefreshCurrent()` 与 `isRegistryRefreshCurrent` 的接线（冲突块 #75，加行）+ `process-provider-registry-runtime.ts` 的 config 源变更监听。
  - `workspace-model-runtime.ts` 的探测 app 缓存与 `canReusePushedRefresh` 判断（冲突块 #88）。
  - 协议参数 `accountConfigPushed`（`zcode-protocol/index.ts`）与宿主侧 `{pushed: boolean}` 返回值（`zcodeAgentService.ts`，冲突块 #283-285）。

难度：中。难点只在 `runtime-model.ts` 这一处语义冲突；其余是加行。

### (3) KEEP

- `cli/adapters/src/model/system-message-compat.ts`：整文件重贴，上游自 3.14.0 未动，0 冲突。
- `transform.ts:49-52` 的条件（1 个冲突块 #33）。
- `runner-options.ts` 的 `findMisplacedSystemPositions` + `__misplacedSystemPositions` 标记（与 G3 的 provider 自定义头改动混在同一文件，7 个冲突块）。
- `runner-generate.ts` / `runner-stream.ts` 的 `model.system_not_normalized` 警告（0 冲突）。

难度：低–中。

### (4) MERGE（主体 TAKE-UPSTREAM）

- **TAKE-UPSTREAM**：弃用本仓 `c0c48e26c` / `8a2423341` 的全部 CLI 侧实现——`skills/roots.ts`、`commands/roots.ts`、`skills/index.ts`、`commands/index.ts`、`subagents.ts` 的附加目录段、`adapters/src/context/index.ts` 的参数扩展、`contracts/src/path/multi-root.ts`（`additionalDirectoryNamespace`）、`context-source.port.ts` 的扩展、`script-workflow-child-runtime.ts` / `workflow-facade.ts` 的透传、`cold-session-resume.ts` / `v4-gateway.ts` / `v4-bridge.ts` / `v4-workspace-config.ts` 的参数（v4 同名参数类型是 `string[]` 而非 `readonly string[]`，跟随上游）。
- **必须补**（否则回归）：附加目录的子代理在桌面本地会话不可用。两个落点二选一：
  - CLI 侧：`create-app.ts` 在拿到 Host 快照后，再用磁盘 loader 扫附加目录并合并其中的 profile；
  - Host 侧：`packages/services/src/subagents/subagentRuntimeConfig.ts` `prepare(workspace)` 为每个附加目录加 `documentScope`。这需要 `Workspace` 契约带上附加目录。
  - 同时 `loadAgentDefinitions`（运行中重载，`create-app.ts:1004-1007`）走的是同一快照，要一并覆盖。
- **KEEP（改造）**：`packages/shared/test/multiRootTrustBoundaryAudit.test.ts` 的信任边界审计。它的词法断言与流动断言要对着 v4 结构重写——v4 的 `resolveAppRuntimeConfig` 自己就设 `additionalDirectories: options.additionalDirectories`（L126），「装配出口键集合快照」需要更新。
- **跟随上游的用户可见变化**：限定名分隔符 `:` → `/`；附加目录的命令从「同名、cwd 优先、重复进 duplicate 诊断」变成 `<namespace 小写>/<name>` 独立命名（见裁定 A1）。

难度：删除部分低；补 subagent 缺口中。

### (5) TAKE-UPSTREAM

按本组统计口径，gen-ui 相关的 LOCAL_DELTA 共 16 个文件（`apps/zcode-cli` 下 11 个 + `packages/shared` 的 gen-ui 相关 3 个 + `.gitignore`、`.oxfmtrc.json` 两个根配置）。除 `official-plugin-definitions.ts` 的 `defaultEnabled`（裁定 A4）外，CLI/bootstrap 侧的 gen-ui 改动全部弃用。注意 `create-app.ts`、`skills.ts`、`runtime-config.ts` 等文件里同时有别的特性的改动，不能整文件取上游。

### (6) KEEP

上游没有等价机制。重贴挂接点：

| 文件 : 符号                                                                                                                         | v4 结构变化                                                                                                                           | 难度            |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `cli/adapters/src/model/vision-bridge.ts`（OURS_ONLY）                                                                              | 无；只需在 `model/index.ts` 保留 `export * from "./vision-bridge.js"`（冲突块 #19，上游同处删了 `official-coding-plan-gateway` 导出） | 低              |
| `cli/contracts/src/interfaces/vision-bridge.port.ts`（OURS_ONLY）                                                                   | 无                                                                                                                                    | 低              |
| `cli/core/src/runtime/helpers/vision-fallback.ts`（OURS_ONLY）                                                                      | 无                                                                                                                                    | 低              |
| `cli/core/src/runtime/methods/model.ts`：`runModelTextRequest` 包装 + `runModelTextRequestAttempt`                                  | 函数体大改、形状不变；冲突只有 import 块（#100）。重贴 = 把 v4 的函数体改名，外面加包装                                               | 中              |
| `cli/core/src/runtime/types.ts`：`MemoryRuntimeConfig.provider`、`VisionFallbackRuntimeConfig`、`AgentRuntimeDeps.visionBridgePort` | 与 v4 新增的 `McpStartupPolicy` 等相邻（冲突块 #104-105）                                                                             | 低              |
| `cli/core/src/runtime/agent-runtime.ts`：`this.visionBridgePort = deps.visionBridgePort`                                            | 与 v4 的 `configureOffPeakRuntime(...)` 相邻（冲突块 #95）                                                                            | 低              |
| `cli/bootstrap/src/app/vision-bridge-port.ts`、`vision-fallback-config.ts`（OURS_ONLY）                                             | 依赖 G3 的 TLS 字段（见上）                                                                                                           | 低（取决于 G3） |
| `cli/bootstrap/src/app/runtime-config.ts`：`visionFallback: {cacheFilePath, ...readVisionFallbackSettings(env)}`                    | 0 冲突                                                                                                                                | 低              |
| `cli/bootstrap/src/app/create-app.ts`：`createVisionBridgePort({env, registry})` + 注入 `visionBridgePort`                          | 与附加目录、gen-ui、subagent 快照改动相邻（冲突块 #52-54）                                                                            | 中              |

需要留意的两点：

- v4 的 `runModelTextRequest` 里新增 `recordRequestContextComposition`（请求相位计数）。桥接重试是第二次调用 attempt 函数，会再记一次（推断，需确认是否重复计数）。
- `vision-fallback-config.ts` 直接读 `~/.yazcode/v2/setting.json`，路径随 G1 改名。

### (7)

- **7a MERGE**：把根 `hooks.json` 回退移植到 v4 的异步 `listPluginHookSources`（`fileExistsAsync` / `materials.fileExists`、`await realpathOrSelf`），**并**把该路径加入 `computeWorkspacePluginDeclarationDigest` 的摘要集合。
- **7b KEEP**：`zip-source.ts` 的 `fromBuffer` 改动自动合并干净；测试 `plugin-zip-extract.test.mjs` 需改 vitest。`yauzl` 版本号提升可弃。
- **7c TAKE-UPSTREAM**：`db0737079` 整个提交弃用，包括它带回的 contracts 测试与 `contracts/package.json` 的 `tsx`/test 脚本（v4 用 vitest，且上游自带这些测试）。

---

## 4. 文件级清单

TSV，三列：路径 / 裁决 / 说明。「他组」表示文件在 G4 候选清单里但改动属于别的特性组，只给出归属。

### 4.1 apps/zcode-cli —— 有冲突块的文件（清单内全部 38 个）

```
apps/zcode-cli/.gitignore	TAKE-UPSTREAM	visualize vendored 资产的忽略例外，v4 已有同条目
apps/zcode-cli/package.json	DROP	本仓加的 node:test 根脚本；v4 是 turbo+vitest
apps/zcode-cli/packages/adapters/package.json	KEEP(部分)	保留 zip 测试所需；弃 test 脚本与 yauzl 版本提升（v4 为 vitest tests）
apps/zcode-cli/packages/adapters/src/auth/coding-plan-api-key.ts	他组(G2)	assertOfficialServiceAvailable 审计版短路
apps/zcode-cli/packages/adapters/src/commands/index.ts	TAKE-UPSTREAM	附加目录 namespace 标注，v4 改为 <ns>/<name> 命名
apps/zcode-cli/packages/adapters/src/commands/roots.ts	TAKE-UPSTREAM	附加目录段用上游；保留 .yazcode 用户目录改名(G1)
apps/zcode-cli/packages/adapters/src/context/index.ts	TAKE-UPSTREAM	detectEnvInfo 的附加目录参数在 v4 无消费方
apps/zcode-cli/packages/adapters/src/model/index.ts	KEEP	视觉桥接导出
apps/zcode-cli/packages/adapters/src/model/model-execution.ts	他组(G3)	自签证书/TLS 传输
apps/zcode-cli/packages/adapters/src/model/retry-budget.ts	TAKE-UPSTREAM	用上游 SingleAttempt 实现
apps/zcode-cli/packages/adapters/src/model/runner-options.ts	KEEP + 他组(G3)	system 诊断标记保留；provider 自定义头归 G3
apps/zcode-cli/packages/adapters/src/model/transform.ts	KEEP	归一条件放宽为非 anthropic
apps/zcode-cli/packages/adapters/src/plugins/hook-sources.ts	MERGE	Codex 根 hooks.json 回退移植到异步 loader
apps/zcode-cli/packages/adapters/src/plugins/mcp.ts	他组(G2)	readExternalEnvVar 官方服务开关
apps/zcode-cli/packages/adapters/src/skills/index.ts	TAKE-UPSTREAM	qualifiedName 分隔符随上游
apps/zcode-cli/packages/adapters/src/skills/roots.ts	TAKE-UPSTREAM	附加目录段用上游；保留 .yazcode 用户目录改名(G1)
apps/zcode-cli/packages/bootstrap/package.json	他组(G8)	测试脚本
apps/zcode-cli/packages/bootstrap/src/app/bundled-plugins.ts	TAKE-UPSTREAM + 他组(G6)	isSeedUsable 上游已有(L689,700)；runtimeSubtrees 归 G6
apps/zcode-cli/packages/bootstrap/src/app/create-app.ts	MERGE	视觉桥接注入 KEEP；附加目录/gen-ui 段取上游；subagent 快照缺口在此补
apps/zcode-cli/packages/bootstrap/src/app/official-plugin-definitions.ts	ASK + 他组(G6)	visualize defaultEnabled 开/关待裁定；办公插件与 CUA 归 G6
apps/zcode-cli/packages/bootstrap/src/app/script-workflow-child-runtime.ts	TAKE-UPSTREAM	附加目录透传，v4 用 createWorkflowChildSkillPort
apps/zcode-cli/packages/bootstrap/src/app/types.ts	KEEP(加行)	import 并列
apps/zcode-cli/packages/bootstrap/src/skills.ts	TAKE-UPSTREAM	v4 同样有 filterVisualizeSkillRoots
apps/zcode-cli/packages/bootstrap/src/subagents.ts	MERGE	磁盘 loader 段取上游；Host 快照缺口需补
apps/zcode-cli/packages/bootstrap/src/zcode-protocol-entrypoint.ts	KEEP	registry refresh 新鲜度接线(加行)
apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/cold-session-resume.ts	TAKE-UPSTREAM	v4 自带 additionalDirectories 参数
apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/v4-gateway.ts	TAKE-UPSTREAM	同上
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/server-operations.ts	KEEP + TAKE-UPSTREAM	附加目录段取上游；memoryProvider 见裁定 A5
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/session-mapper.ts	TAKE-UPSTREAM	v4 已含 messageCount 修复
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/skill-reference-catalog.ts	TAKE-UPSTREAM	v4 同样有 includeVisualize
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/v4-bridge.ts	TAKE-UPSTREAM	v4 自带 additionalDirectories 参数
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/workspace-model-runtime.ts	MERGE	探测 app 缓存与去重判断保留
apps/zcode-cli/packages/contracts/package.json	DROP	本仓加的 tsx 与 node:test 脚本
apps/zcode-cli/packages/contracts/src/model/index.ts	TAKE-UPSTREAM	用上游 SingleAttempt
apps/zcode-cli/packages/core/package.json	DROP	本仓加的 node:test 脚本
apps/zcode-cli/packages/core/src/context/builder.ts	TAKE-UPSTREAM	v4 已传 hasGenUiOutputDirectory
apps/zcode-cli/packages/core/src/context/sections/desktop.ts	TAKE-UPSTREAM	v4 重写为环境公告
apps/zcode-cli/packages/core/src/context/sections/env-info.ts	TAKE-UPSTREAM	v4 自带附加目录渲染
apps/zcode-cli/packages/core/src/runtime/agent-runtime.ts	KEEP	视觉桥接端口赋值
apps/zcode-cli/packages/core/src/runtime/methods/context.ts	TAKE-UPSTREAM	gen-ui 与附加目录段 v4 均已有
apps/zcode-cli/packages/core/src/runtime/methods/model.ts	KEEP	视觉桥接包装层
apps/zcode-cli/packages/core/src/runtime/methods/runtime-model.ts	TAKE-UPSTREAM	弃本仓「调用层预算优先」，改用 createRuntimeModel 的 retryBudget 参数
apps/zcode-cli/packages/core/src/runtime/methods/workspace-generate-text.ts	MERGE	10s 上限保留；预算改经 createRuntimeModel；输出预算取上游 512
apps/zcode-cli/packages/core/src/runtime/types.ts	KEEP(部分)	保留视觉桥接类型；弃 additionalDirectories 与 genUi 的本仓注释
apps/zcode-cli/packages/cli/scripts/build.mjs	他组(G8)	宿主环境剥离原语
apps/zcode-cli/packages/node-repl-host/scripts/build.mjs	他组(G6)	CUA driver 打包
apps/zcode-cli/packages/node-repl-host/src/server.ts	他组(G6)	CUA 运行时
apps/zcode-cli/packages/zcode-cua-plugin/package.json	他组(G6)	CUA 插件版本与描述
apps/zcode-cli/packages/zcode-cua-plugin/.zcode-plugin/plugin.json	他组(G6)	CUA 插件清单版本
apps/zcode-cli/packages/zcode-cua-plugin/scripts/computer-use-client.mjs	他组(G6)	CUA 客户端脚本（10 个冲突块）
apps/zcode-cli/packages/browser-use-plugin/package.json	他组(G1/G6)	描述文案里的 yazcode 改名
apps/zcode-cli/packages/documents-plugin/skills/docx/SKILL.md	他组(G6)	本仓加的 ops 技能分流交叉引用
apps/zcode-cli/packages/pdf-plugin/skills/pdf/SKILL.md	他组(G6)	同上
apps/zcode-cli/packages/spreadsheets-plugin/skills/xlsx/SKILL.md	他组(G6)	同上
```

### 4.2 apps/zcode-cli —— 0 冲突或本仓独有的本组文件

```
apps/zcode-cli/packages/adapters/src/model/system-message-compat.ts	KEEP	整文件重贴，上游自 3.14.0 未动
apps/zcode-cli/packages/adapters/src/model/system-message-compat.test.ts	KEEP(改写)	node:test → vitest，挪到 adapters/tests
apps/zcode-cli/packages/adapters/src/model/runner-generate.ts	KEEP	system 未归一警告，0 冲突
apps/zcode-cli/packages/adapters/src/model/runner-stream.ts	KEEP	同上
apps/zcode-cli/packages/adapters/src/model/retry-budget.test.ts	DROP	对应实现改用上游
apps/zcode-cli/packages/adapters/src/model/vision-bridge.ts	KEEP	本仓独有
apps/zcode-cli/packages/adapters/src/model/vision-bridge.test.ts	KEEP(改写)	vitest
apps/zcode-cli/packages/adapters/src/model/provider-request-headers.ts	他组(G3)	provider 自定义头保护头解析（本仓独有）
apps/zcode-cli/packages/adapters/src/model/provider-request-headers.test.ts	他组(G3)	同上
apps/zcode-cli/packages/adapters/src/plugins/zip-source.ts	KEEP	fromBuffer 修复，0 冲突
apps/zcode-cli/packages/adapters/src/skills/roots.test.ts	DROP	附加目录用上游实现
apps/zcode-cli/packages/adapters/src/commands/roots.test.ts	DROP	同上
apps/zcode-cli/packages/adapters/src/network/incoming-response.ts	他组(G3)	TLS/代理响应处理
apps/zcode-cli/packages/adapters/src/network/incoming-response.test.ts	他组(G3)	同上（本仓独有）
apps/zcode-cli/packages/adapters/src/http/index.ts	他组(G3)	HTTP 客户端 TLS 选项
apps/zcode-cli/packages/adapters/src/network/proxy-fetch.ts	他组(G3)	代理 fetch
apps/zcode-cli/packages/bootstrap/src/app/runtime-config.ts	KEEP	visionFallback 段保留；genUiOutputRoot 行与 v4 逐字相同
apps/zcode-cli/packages/bootstrap/src/app/vision-bridge-port.ts	KEEP	本仓独有；依赖 G3 的 TLS 字段
apps/zcode-cli/packages/bootstrap/src/app/vision-fallback-config.ts	KEEP	本仓独有
apps/zcode-cli/packages/bootstrap/src/app/workflow-facade.ts	TAKE-UPSTREAM	附加目录透传
apps/zcode-cli/packages/bootstrap/src/custom-commands.ts	TAKE-UPSTREAM	v4 自带 additionalDirectories
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/server-types.ts	KEEP + TAKE-UPSTREAM	isRegistryRefreshCurrent 保留；memoryProvider 改回上游 memoryEnabled
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/registry-refresh-freshness.ts	KEEP	本仓独有
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/registry-refresh-freshness.test.ts	KEEP(改写)	vitest
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/workspace-model-runtime.test.ts	KEEP(改写)	vitest
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/v4-workspace-config.ts	TAKE-UPSTREAM	附加目录透传
apps/zcode-cli/packages/bootstrap/src/zcode-protocol/slash-commands.ts	他组(G1/G6)	技能清单描述
apps/zcode-cli/packages/contracts/src/interfaces/vision-bridge.port.ts	KEEP	本仓独有
apps/zcode-cli/packages/contracts/src/path/multi-root.ts	DROP	上游用 basename
apps/zcode-cli/packages/contracts/src/path/index.ts	DROP	multi-root 导出
apps/zcode-cli/packages/contracts/src/interfaces/context-source.port.ts	DROP	v4 无消费方
apps/zcode-cli/packages/contracts/src/interfaces/index.ts	DROP(部分)	vision-bridge 导出保留，context-source 扩展弃
apps/zcode-cli/packages/contracts/src/commands/index.ts	DROP	本仓加的 namespace 元数据，上游用改名方案
apps/zcode-cli/packages/contracts/src/skills/index.ts	DROP	同上
apps/zcode-cli/packages/contracts/src/events/in-memory-session-event-store.ts	TAKE-UPSTREAM	v4 已含
apps/zcode-cli/packages/contracts/src/events/session-event-retention.ts	TAKE-UPSTREAM	v4 已含
apps/zcode-cli/packages/contracts/src/index.ts	DROP	本仓加的 path 导出
apps/zcode-cli/packages/contracts/test/in-memory-session-event-store.test.ts	DROP	上游自带
apps/zcode-cli/packages/contracts/test/session-event-retention.test.ts	DROP	上游自带
apps/zcode-cli/packages/core/src/runtime/deps.ts	KEEP	visionBridgePort 依赖
apps/zcode-cli/packages/core/src/runtime/internal.ts	KEEP	同上
apps/zcode-cli/packages/core/src/runtime/helpers/index.ts	KEEP	同上
apps/zcode-cli/packages/core/src/runtime/helpers/vision-fallback.ts	KEEP	本仓独有
apps/zcode-cli/packages/core/test/runtime/vision-fallback.test.ts	KEEP(改写)	vitest，挪到 core/tests
apps/zcode-cli/packages/core/test/runtime/env-info-additional-directories.test.ts	DROP	v4 自带测试
apps/zcode-cli/packages/core/src/context/types.ts	DROP	本仓加的 genUiOutputDirectory / additionalDirectories 字段，v4 另有形状
apps/zcode-cli/tests/plugin-hook-sources-compat.test.mjs	KEEP(改写)	改为 vitest 并挪到 adapters/tests
apps/zcode-cli/tests/plugin-zip-extract.test.mjs	KEEP(改写)	同上
apps/zcode-cli/packages/visualize-plugin/** (26 文件)	TAKE-UPSTREAM	本仓全是未改动的上游 blob，v4 为 0.1.2
```

CLI 下其余 LOCAL_DELTA（约 70 个文件）不属于本组七个特性：`.yazcode` 数据根改名（G1，如 `config/*`、`storage/*`、`logging/index.ts`、`workflow/index.ts`、`script-workflow-*`、`builtin-prompt-command.ts`、`cli/src/*`）、官方服务开关与遥测（G2，`auth/*`、`telemetry/*`）、CUA/browser-use/办公插件（G6）、`session-debug.ts` 的 prefill 指标（G5）。

### 4.3 packages/services、packages/shared、根配置 —— 本组相关

```
packages/services/src/openviking/hookCommands.ts	KEEP	本仓独有；renderHooks / resolveTranscriptRoot
packages/services/src/openviking/mcpProxy.ts	KEEP	本仓独有
packages/services/src/openviking/openviking.ts	KEEP	本仓独有
packages/services/src/openviking/openvikingService.ts	KEEP	写入改走 withFileLock
packages/services/test/openvikingMcpInstall.test.ts	KEEP	安装与 MCP 握手自检用例（本仓独有）
packages/services/test/openvikingService.test.ts	KEEP	补文件锁用例
packages/services/src/setting/redactSettingsForLog.ts	KEEP	OV userKey 脱敏
packages/services/test/settingLogRedaction.test.ts	KEEP	设置日志脱敏用例（本仓独有）
packages/services/src/node.ts	KEEP + 他组	OV 注册/对账/三态下发保留；其余归 G1/G2/G3/G5
packages/services/src/accessor.ts	KEEP + 他组	IOpenVikingService 加行
packages/services/src/index.ts	KEEP + 他组	加行
packages/services/src/zcode-agent/zcodeAgentService.ts	MERGE + 他组	探测 pushed 返回值与附加目录下发保留；其余归 G2/G3/G5
packages/services/src/setting/settingService.ts	他组(G2)	官方服务开关；日志脱敏加行属 OV
packages/services/src/session/taskIndexRepo.ts	ASK	本仓项目表列 vs 上游虚拟项目
packages/services/src/session/tasksDatabase/migrations.ts	ASK	迁移 id 0004 与上游撞车
packages/services/src/zcode-agent/zcodeTaskIndexSyncer.ts	ASK	项目归属盖章
packages/services/src/zcode-agent/zcodeTaskServiceAdapter.ts	ASK	上游已有同形参数
packages/services/src/bots/providers/feishuProvider.ts	他组(G5)	AstrBot 桥接
packages/services/src/bots/telegramChannelRuntime.ts	他组(G5)	Bots 传输
packages/services/src/bots/weixinChannelRuntime.ts	他组(G5)	Bots 传输
packages/services/src/bots/workspaceHelpers.ts	他组(G5)	Bots 工作区
packages/services/src/project/**, session/projectRepository.ts, session/remotePolicy.ts, zcode-agent/sessionProjectContext.ts, session/tasksDatabase/projects-v4.ts, schema.baseline.sql, test/project*.test.ts, test/remotePolicy.test.ts, test/sessionProjectContext.test.ts	ASK	本仓项目实体；上游有完整虚拟项目栈
packages/shared/src/channels.ts	KEEP + 他组	OpenViking 通道加行
packages/shared/src/protocol.ts	KEEP + 他组	memoryProvider / openvikingConnection / visionFallback
packages/shared/src/validation.ts	KEEP + 他组	同上
packages/shared/src/validationAppSettings.ts	KEEP + 他组	同上
packages/shared/src/zcode-protocol/index.ts	MERGE + 他组	accountConfigPushed 保留；memoryProvider/openvikingConnection 建议弃；附加目录取上游
packages/shared/src/zcode-protocol-v4/transport.ts	TAKE-UPSTREAM	v4 自带附加目录字段
packages/shared/src/tool-plan-adapter.ts	TAKE-UPSTREAM	v4 已含
packages/shared/package.json	他组(G8)	依赖与脚本
packages/shared/src/dynamic-workflow-feature.ts	他组(G2)	动态工作流灰度开关
packages/shared/src/runtimeEnv.ts	他组(G1/G8)	运行环境键洗涤
packages/shared/test/multiRootProtocol.test.ts	DROP(部分)	协议形状与上游一致，保留必要差异用例
packages/shared/test/multiRootTrustBoundaryAudit.test.ts	KEEP(改造)	对着 v4 结构重写断言
packages/shared/test/visionFallbackSettings.test.ts	KEEP	设置 schema 用例（本仓独有）
packages/shared/src/gen-ui/fileProtocol.ts	他组(G5)	渲染链
packages/shared/src/gen-ui/index.ts	他组(G5)	gen-ui 领域类型
packages/shared/src/node/genUiPaths.ts	他组(G5)	输出目录派生
packages/client/src/remoteServiceAccess.ts	KEEP + 他组	加行
packages/desktop/electron-builder.config.js	KEEP + 他组	OV extraResources
packages/desktop/src/host/remoteWorkspaceServiceCollection.ts	KEEP + 他组	三态下发的第二处
packages/ui/src/settings/MemorySettingsSection.tsx	KEEP(他组主导)	三态设置页，归 G5
vendor/openviking/** (68 文件)	KEEP	原样保留；host.mjs 的 locate() 回退顺序含 .yazcode
scripts/check-vendor-openviking.mjs, scripts/probe-ov-*.ts, scripts/test/ov-*.test.mjs, scripts/test/check-vendor-openviking.test.mjs	KEEP	漂移门禁与探针脚本（本仓独有）
.github/workflows/vendor-openviking-check.yml	他组(G8)	随 vendor 保留
.oxlintrc.json	他组(G8)	vendor/openviking lint 忽略
docs/specs/memory-provider-selection.md, docs/specs/host-env-injection-boundary.md, docs/specs/probe-registry-refresh-dedup.md, docs/specs/vision-fallback.md, docs/specs/gen-ui-inline-visualization.md, docs/specs/multi-root-projects.md	KEEP	随各自特性；multi-root 与 gen-ui 需按裁决改写
```

### 4.4 清单内其余有冲突文件（不属 G4）

- `packages/ui/**`（19 个）：i18n、设置页、composer、会话面板——G5。
- `packages/desktop/src/main/index.ts`、`desktopHostProcess.ts`、`desktopWindowLifecycle.ts`、`scripts/prepare-agent-node-bundle.mjs`、`scripts/bundle.mjs`、`tsconfig.preload.json`：G1/G2/G5/G8。
- `packages/server/src/remote/connect.ts`、`packages/zcode-cua/package.json`：G1/G6。
- `package.json`、`pnpm-lock.yaml`、`config/provider/zcode-builtin.json`、`NOTICE.md`、`THIRD-PARTY-NOTICES.md`、`third-party/**`、`README.md`、`AGENTS.md`、`.oxfmtrc.json`：G1/G3/G6/G8。

---

## 5. 重贴 / 合并的结构风险

**R1（特性 2，确定会踩）** 预算注入方式语义冲突。
本仓在 3.14 上让调用层预算优先（`runtime-model.ts:42-61`）；v4 明确 runtime 层优先（`runtime-model.ts:85-91, 113-146`，`withOutermostRuntimeLayer`）。把本仓的 `runWithModelInvocationContext({modelRetryBudget: Single})` 原样贴回 v4，会被句柄上的 taskType 预算盖掉，探测恢复 10 次重试且没有任何报错。必须改用 `createRuntimeModel(..., {retryBudget: SingleAttempt})`。同类风险面：任何依赖「调用层覆盖 runtime 层」的本仓改动。

**R2（特性 4，确定会踩）** 附加目录的子代理在桌面会话回归。
v4 桌面本地会话走 Host 快照（`create-app.ts:261-271`），快照不含附加目录（`subagentRuntimeConfig.ts:200`），上游自己标为 `needs-triage`。本仓现状可用。只做 TAKE-UPSTREAM 不补，用户放在附加目录的 subagent 会消失，且没有报错。

**R3（特性 4，宿主侧）** 迁移 id 撞车。
本仓 `0004_projects`（`packages/services/src/session/tasksDatabase/migrations.ts:69`，建 `projects`/`project_roots` 表 + `tasks` 三列）；上游 `0004_project_execution_scopes`（v4 同文件 L99）及后续 0006/0007。同一迁移账本 `tasks_schema_migration` 里 id 与 checksum 都对不上。存量用户的 `tasks-index.sqlite` 需要一次性数据迁移，且本仓的 `tasks.project_id/root_path/execution_directories` 三列与两张表在上游 schema 基线里不存在（会撞 `check-sqlite-schema` 门禁）。归 G5/G8 主导，但由本组的 CLI 裁决触发。

**R4（特性 1）** 配置文件写入无锁。
本仓 OV 对 `~/.yazcode/cli/config.json` 是无锁整文件写；v4 所有写入点都在 `withFileLock` 内重读再原子写，且每次建会话都可能触发 visualize 迁移重写。丢失更新的后果是 v4 的迁移重做（良性）或 OV 的改动被覆盖（下一次启动对账会修复）。建议对齐，不阻塞。

**R5（特性 1）** MCP 与 hooks 的生效时机在 v4 分叉。
MCP 配置变成被监听的动态源，hooks 仍是创建时冻结。OV `install()` 之后，`openviking_*` 工具可能对已开会话生效而 hooks 不生效——正是 spec 核心约束 4 禁止的「半开状态」的一个新来源（推断，需实测动态源是否对已开会话重连）。

**R6（特性 1）** SessionStart 上下文去重。
v4 `methods/hooks.ts` 对重开时的 SessionStart 结果做逐字去重。OV 的 SessionStart 注入依赖这条通路。推断兼容，需实测 resume/fork 后 OV 上下文仍在模型可见历史里。

**R7（特性 5 → G5）** CLI 与渲染链必须同版。
v4 的 visualize 技能是 0.1.2，上下文正文提到「restricted window.zcode bridge」与 `<untrusted_gen_ui_state>`（`sections/desktop.ts:17-21`）。本仓 P1 渲染器是 iframe `sandbox="allow-scripts"` + CDN 白名单、无桥（`docs/specs/gen-ui-inline-visualization.md`）。CLI 侧 TAKE-UPSTREAM 后，技能产出的 fragment 依赖桥与 vendored 资产路径，本仓渲染器无法等价渲染（推断，未逐项比对 fragment 契约）。

**R8（特性 6）** 对 G3 的依赖。
`vision-bridge-port.ts` 读 `allowInsecureTls` / `tlsCaPath`，v4 无此字段。G3 若弃用 TLS 选项，这里删两行即可；若保留则无感。另外 v4 `runModelTextRequest` 新增的上下文组成记账在桥接重试时会记两次（推断）。

**R9（特性 7a）** 信任摘要不覆盖 Codex hook 文件。
只改 loader 不改 `computeWorkspacePluginDeclarationDigest`，会留下「用户已信任的项目目录插件，其根 `hooks.json` 可被改写而不使信任失效」的口子。重贴时两处必须同改。

**R10（横切）** CLI 测试框架。
v4 全线 vitest + `tests/` 目录。本仓 node:test 风格测试若只是文件保留，不会被任何 `pnpm test` 执行——KEEP 的特性会失去回归保护而不报错。涉及：`vision-bridge.test.ts`、`vision-fallback.test.ts`、`system-message-compat.test.ts`、`registry-refresh-freshness.test.ts`、`workspace-model-runtime.test.ts`、两个根 `.mjs` 测试。

**R11（横切）** 数据根改名要覆盖 v4 新文件。
`.zcode → .yazcode` 的用户目录改名（G1）在本组 TAKE-UPSTREAM 的文件里不能一并丢：`skills/roots.ts`、`commands/roots.ts` 的 `USER_ZCODE_DIR` 要保留。v4 新增的 `skills/catalog.ts:43,225`（监听 `~/.zcode/skills`）与 `dynamic-mcp-config.ts:45`（`~/.agents/mcp.json` 回退）是本仓没有的文件，G1 的改名清单需要扩到这些新文件。

**R12（横切）** OV 与设置页 MCP 互斥是既有缺口。
两个版本都是「Host 传了非空 `mcpServers` 就整体替换磁盘 server」。重基线不会让它变好或变坏，但 v4 把 MCP 做成动态源后修起来更容易（在 `resolveEffectiveMcpConfiguration` 合并用户来源）。

---

## 6. 需用户裁定的事项

**A1. 附加目录的限定名分隔符与命令命名**
跟随上游（`backend/review`，命令改名 `backend/review`）还是保留本仓（`backend:review`，命令不改名、cwd 优先）。
推荐：跟随上游。零本地差异；v4 的 UI mention 列表与 `#` 项目引用与 CLI 共用同一个 qualifiedName（B16「prompt 与 UI 共用」），保留本仓写法会让 CLI 与 v4 UI 对不上。代价：已有用户习惯的 `backend:review` 写法失效。

**A2. 附加目录子代理的缺口在重基线时补，还是等上游**
推荐：补。不补就是静默回归（R2）。落点推荐 Host 侧 `subagentRuntimeConfig.ts`（单一事实源，运行中重载也覆盖），代价是 `Workspace` 契约要带附加目录；CLI 侧合并更省协议改动但要同时处理 `loadAgentDefinitions`。可回贡上游。

**A3. 多目录项目的宿主侧怎么走（跨组，G5 主导）**
上游 v4 有完整的虚拟项目栈（`packages/services/src/project-storage/`、`project/`、任务树侧栏、自动归档、`resolveSessionDirectories`），本仓是一套自建的项目实体。

- (a) 整体采用上游虚拟项目，写一次性迁移把本仓 `projects`/`project_roots` 与 `tasks` 三列迁过去；
- (b) 保留本仓项目实体，在上游协议形状上重贴。
  推荐 (a)。(b) 要在 6 个以上高冲突文件上长期维护分叉，且绕不开 R3 的迁移 id 撞车。注意语义差异：上游 B17「普通任务不存创建时目录快照」，本仓「任务行首发前固化、之后改项目 roots 不改写已存在任务」——采用 (a) 会改变这一条用户可见行为。

**A4. visualize 插件默认开还是关**
上游 v4 默认关，并用一次性迁移把存量显式开关也关掉；本仓默认开（Gen UI 开箱可用）。

- (a) 跟随上游默认关：零本地差异，用户需在插件管理里手动启用才有内联视图；
- (b) 保留默认开：`official-plugin-definitions.ts` 一行，另需屏蔽 `migrateVisualizeDefaultOffInFileConfig`，否则它会把用户显式开启的状态改回关。
  推荐 (a)，前提是接受「内联可视化不再是开箱行为」。若产品上要保留开箱，选 (b) 并接受 2 处长期差异。

**A5. CLI 线上是否继续下发 `memoryProvider` 三态枚举**
已确认 CLI 不读 `memory.provider`，三态完全靠 `memoryEnabled` 布尔生效；v4 的会话遥测新增了对 `memoryEnabled` 的消费。
推荐：CLI 侧沿用上游 `memoryEnabled` 布尔（Host 下发 `settings.memoryProvider === "local"`），`openvikingConnection` 不下发。可省掉 `server-operations.ts`、`server-types.ts`、协议 schema 三处重贴，且遥测口径自动对齐。设置层的三态与「不兜底」规则不变。

**A6. gen-ui 渲染链是否同步采用上游（跨组，G5 主导）**
CLI 侧 TAKE-UPSTREAM 后，本仓 P1 渲染器大概率无法渲染 v4 技能的产出（R7）。
推荐：渲染链同步采用上游（含 MCP Apps 与 `window.zcode` 桥），本仓 P1 整体退役。若要保留 P1 的「不接 MCP Apps」裁剪，需要把 visualize 技能钉在 0.1.0 并放弃上游后续更新。

**A7. registry refresh 去重与探测 app 缓存是否保留**
这两项是纯性能优化，且挂在 account config 推送链路上（`syncAccountProviderConfigToClient`）——这条链属于官方账号体系，G2 可能整体处置。
推荐：保留（有 spec、有测试、低风险）；若 G2 决定删除 account config 推送链，则去重一并退役，只留 10s 上限与单次尝试。
