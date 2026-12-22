# Spec：桌面打包态 CLI 解析隔离（ZCODE_DESKTOP_PACKAGED）

## 背景

打包版桌面应用从源码仓库目录（或任何含 `apps/zcode-cli/packages/cli/dist/zcode.cjs`
的目录）启动时，Agent 命令解析会先命中启动 cwd 里那份旧 CLI，而不是 App 自带的
`resources/glm/zcode.cjs`；Provider runtime 解析还会回退 `~/.yazcode/server/agents`
与 cwd 的 `bundled-agents`/`bundled-resources`。结果是同一台机器上「源码产物 /
历史远端部署 / 包内运行时」三种 agent 版本串用，数据命名空间与协议版本不可控。
上游 ZCodium 在 #106 / `2007fa1` 已用运行时标记模型修复同构问题，本仓按自身
`.yazcode` 数据根与 Electron Node 跑 `resources/glm/zcode.cjs` 的形态适配实现。

## 产品行为

- **打包态唯一运行时来源**：打包应用内 Agent 只使用 App 自带的
  `resources/glm/zcode.cjs`（由 app 内置 Electron Node runtime 执行），
  Provider runtime 资产也只解析 `process.resourcesPath` 下的 `glm/`。
  启动 cwd、`~/.yazcode/server/agents`、仓库内候选一律不参与。
- **缺失即 fail-closed**：随包 runtime 资产缺失时解析返回「无命令 / null」，
  由调用方报 `ZCode agent server command is not configured` 之类的既有错误，
  不得静默回退到外部 CLI 或历史部署。
- **开发态行为不变**：未打包桌面（`pnpm dev:desktop`、E2E）与远端 SSH/WSL/Docker
  宿主继续走原有候选链（源码 `dist` → Electron runtime → `~/.yazcode/server`），
  远端宿主永远不带该标记，不受本隔离影响。
- **显式覆盖语义不变**：`ZCODE_AGENT_SERVER_COMMAND` 仍是最优先级（打包态同样），
  它是产品既有显式配置通道，不在本单收紧。

## 契约

1. **标记定义**（`packages/shared/src/runtimeEnv.ts`）：
   `ZCODE_DESKTOP_PACKAGED_ENV_KEY = "ZCODE_DESKTOP_PACKAGED"`；
   `isPackagedDesktopRuntime(env = process.env)` 仅在值**严格等于** `"1"` 时为 true。
2. **Main 是唯一决策者**（`packages/desktop/src/main/desktopRuntimeEnv.ts`）：
   `buildHostProcessEnv` 先从继承环境删除该键（用户 shell 的伪造/陈旧值不得进入
   Host），打包态写回 `"1"`，dev 态不写。禁用判定只看 `app.isPackaged`。
3. **桌面 binary 解析**（同一文件）：`resolveBundledZCodeAgentBinaryPath()` 打包态
   只查 `process.resourcesPath/<bundledResourceDir>/<entry>`；缺失返回 `undefined`，
   不再落 cwd / `import.meta.dirname` 候选。开发态候选链原样保留。
4. **Services 侧 runtime 解析**（`packages/services/src/runtime-tools/providerRuntimeResolver.ts`）：
   打包态 `findZCodeAgentRuntimeBinary()` 与 `findZCodeAgentRuntimeNodeBundle()`
   只解析 `process.resourcesPath`，缺失返回 `null`；不回退 `GLM_BINARY_PATH`、
   `~/.yazcode/server/agents`、cwd 的 `bundled-agents`/`bundled-resources` 或
   `import.meta.dirname` 候选。`findBinary("glm")` 打包态跳过 `findGlmDevEntry()`。
5. **命令解析**（`packages/services/src/zcode-agent/zcodeAgentProcessManager.ts`）：
   `resolveDefaultZCodeAgentCommand()` 打包态只走
   `resolveElectronRuntimeZCodeAgentCommand()`；不再调用
   `resolveBundledWorkspaceZCodeAgentCommand()`（cwd 源码产物）与
   `resolveDeployedZCodeAgentBinaryCommand()`（`~/.yazcode` 已部署 binary）。
   仅开发态保留原先「monorepo 源码 → Electron runtime → 已部署 binary」顺序。
6. **可测性**：上述解析函数接受可选的 facts/options 参数（env、cwd、homeDir、
   resourcesPath、是否 Electron runtime 等），默认值仍取真实进程事实；单元测试
   通过参数注入环境与临时目录，不修改 `process.env` / `process.cwd()` /
   `process.platform` / `process.versions` 全局状态。

## 验收场景

1. **打包态隔离（正向）**：env 带 `ZCODE_DESKTOP_PACKAGED=1`，cwd 存在
   `apps/zcode-cli/packages/cli/dist/zcode.cjs`、home 存在
   `~/.yazcode/server/agents/glm/zcode.cjs`、`resources/glm/zcode.cjs` 存在 →
   命令解析与 runtime 解析均只命中 `resources/glm/zcode.cjs`。
2. **打包态缺失（fail-closed）**：同一环境但 `resources/glm` 缺失 →
   `resolveDefaultZCodeAgentCommand` 返回 null，两个 runtime 查找返回 null，
   不回退 cwd/home；`findBinary("glm")` 不返回 dev 源码入口。
3. **开发态不变**：无标记时同样的 cwd 源码产物优先命中；`GLM_BINARY_PATH`
   显式路径与 `~/.yazcode/server/agents` 回退仍然可用。
4. **标记权威性**：继承环境伪造 `ZCODE_DESKTOP_PACKAGED`（`"1"`/`"true"`/`"0"`）时，
   `buildHostProcessEnv` 的 host env 构建原语在 dev 态一律删除该键、打包态一律写
   `"1"`；`isPackagedDesktopRuntime` 只认严格 `"1"`。
5. **门禁**：`pnpm typecheck`、`pnpm lint`、`pnpm fmt:check`、
   `pnpm architecture:check --changed` 与新增 node:test 全绿。真实 Windows 打包态
   从源码目录启动的实机验证由 workwin 后续执行。
