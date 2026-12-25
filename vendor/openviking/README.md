# OpenViking 客户端集成运行时（vendored）

本目录是 [OpenViking](https://github.com/volcengine/OpenViking) 仓库
`examples/` 下客户端集成代码的 **vendored 副本**，供 yazcode 的「记忆提供方 =
OpenViking」档位使用。

## 许可与来源

- 版权：volcengine（火山引擎）
- 许可：**Apache License 2.0**（OpenViking 官方 README 的分组件许可声明：
  Main Project = AGPLv3，而 `examples/` = Apache 2.0）
- 来源仓库：https://github.com/volcengine/OpenViking
- 当前同步基线：**上游 main commit `f0b6cdcd98aa08606d2037ca0ca7e2b34e75b9fe`**
  （2026-12-24，`feat(installer): uninstall every harness through --uninstall (#9857)`；
  integration **1.0.10**）。release tag `v0.6.0`
  （`b8340cc3dbd13414f71f79cd7104233f03887222`）内 vendored 文件与 main 相同（差异仅在
  `examples/memory-plugin-shared/installer/` 等非 vendor 范围）；官方 latest bundle
  端点（`https://openviking.net/install/v1/zcode.json`，`version: "20261224-f0b6cdcd98"`）
  同为该 commit。
- 同步自：`examples/agent-hook-plugin`（裁剪为 zcode host）+
  `examples/memory-plugin-shared/lib/install`

**AGPL-3.0 不适用于本目录**：主项目的 AGPL 只覆盖 server 端，本目录是 Apache-2.0
的客户端集成代码，可随本项目闭源分发，只需保留版权与许可声明。

## 1.0.10 变化（相对 1.0.8）

4 个文件变更、无新增/删除（均按上游原样同步；`host.mjs`、`decode.mjs`、`hooks.json`、
`.mcp.json`、`server-features.json` 字节未变）：

- `plugin.json` / `openviking.integration.json`：1.0.8 → 1.0.10。
- `lib/recall-core.mjs`：下线已弃用的 `/api/v1/search/recall` 端点调用与旧版降级链
  （上游 #9810），只保留 `/api/v1/search/search` context 路径——服务端 0.6.0 已移除
  `/api/v1/search/recall`，这是本次升级的关键兼容项。
- `lib/doctor-core.mjs`：同步移除 `/search/recall` 降级检查逻辑（#9810）。

## 1.0.8 变化（相对 1.0.4）

9 个文件变更、无新增/删除（均按上游原样同步；`host.mjs`、`decode.mjs`、`hooks.json`、
`.mcp.json`、`server-features.json` 字节未变）：

- `plugin.json` / `openviking.integration.json`：1.0.4 → 1.0.8（plugin 描述新增 MiniMax Code）。
- `lib/config-schema.mjs`：新增 mcode harness 默认值。
- `lib/doctor-core.mjs`：识别 cmd.exe 双引号 hook 路径（`"%USERPROFILE%/…"` / 盘符），
  `sweepEnv` 支持 `debugHint`。
- `lib/recall-core.mjs`：legacy peer recall 在 actor scope 下排除共享根与已见 URI（#9312）。
- `lib/seal-core.mjs`：隐私提示改走 `ov privacy upsert` CLI，适配 0.5.10 MCP 工具精简。
- `lib/uri-guard.mjs`：argv / `ov` 命令识别重写（#9440）。
- `scripts/ov-memory-doctor.mjs`：mcode 支持与 doctor 文案。
- `memory-plugin-shared/lib/install/registrations.mjs`：1.0.8 安装登记适配。

## 1.0.4 变化（相对 1.0.1）

- 原生 Windows 支持：`lib/home.mjs`（Windows 用 `USERPROFILE`、其余 `HOME`）、`win-path.mjs`、
  `atomic-write.mjs`、`hook-io.mjs`、`plugin-tags.mjs`、`cli-launch.mjs` 与统一入口
  `lib/flow/entry.mjs`；`scripts/hook.mjs` 缩减为薄入口，`host.mjs` 的 rollout 路径改用
  `userHome()`（本 fork 仍保留 `locate()` 的 `OPENVIKING_TRANSCRIPT_ROOT` / `~/.yazcode` 覆盖）。
- OpenClaw / Hermes / Magpie 收敛到共享 flow；`memory-plugin-shared/lib/install` 新增
  `registrations.mjs`。

## 1.0.1 架构变化（issue #58）

- 各 harness 收敛为 `hosts/<client>/` 目录（`host.mjs` + `decode.mjs` + `hooks.json`
  + `fixtures/`）；`hosts/index.mjs` 按 client id **动态 import**，不再维护静态
  dispatch 表（26.5.12 #49 的静态 import 断链形态不复存在）。
- 共享运行时从 `examples/memory-plugin-shared/lib` 迁入插件自身的 `lib/`，采集/
  提交/召回/离线队列/会话开场收敛到 `lib/flow/`；`scripts/` 与 `servers/` 通过
  `../lib/*` 在同一插件根内引用，不再跨目录依赖 `memory-plugin-shared`。
- `memory-plugin-shared/lib` 上游只剩 `install/`（官方安装器辅助）。

## 同步方式

1. 取上游 **main commit `f0b6cdcd98aa08606d2037ca0ca7e2b34e75b9fe`**（integration 1.0.10；
   `v0.6.0` tag 内 vendored 文件与 main 相同；历史提示：1.0.8 同步曾以 main 为准，
   当时 `v0.5.10` tag 内为 1.0.6）。
2. 按目录映射复制：
   - `examples/agent-hook-plugin/hosts/zcode/` → `zcode/hosts/zcode/`
     （`.mcp.json` / `hooks.json` / `openviking.integration.json` / `host.mjs` /
     `decode.mjs` / `fixtures/`）
   - `examples/agent-hook-plugin/hosts/index.mjs` → `zcode/hosts/index.mjs`
   - `examples/agent-hook-plugin/lib/` → `zcode/lib/`（含 `flow/`、`server-features.json`）
   - `examples/agent-hook-plugin/scripts/` → `zcode/scripts/`
     （`hook.mjs` / `uri-guard.mjs` / `ov-memory-doctor.mjs`）
   - `examples/agent-hook-plugin/servers/` → `zcode/servers/`
   - `examples/agent-hook-plugin/plugin.json` → `zcode/plugin.json`
   - `examples/memory-plugin-shared/lib/install/` → `memory-plugin-shared/lib/install/`
   - `examples/LICENSE` → `vendor/openviking/LICENSE`
   - **不拷** `skills/`（用户定不 vendor）
   - **白名单裁剪**（与门禁 `isTrimmed` 严格一致）：
     - 非 zcode 的 `hosts/<name>/` 目录（动态 import 未命中时 `loadHost` 返回
       null，不产生断链）；
     - `scripts/statusline.mjs`（只服务 Claude Code 状态栏，静态 import 已裁掉的
       `hosts/claude-code`）；
     - `tests/`、`DESIGN.md`、`README*.md`、`*.d.mts`、`lib/setup-wizard.mjs`；
     - `agent-hook-plugin` 顶层安装器资产（`.claude-plugin/`、`.codex-plugin/`、
       `commands/`、`hooks/`、`mods/`、根 `.mcp.json`、`.gitignore`）；
     - `memory-plugin-shared` 下除 `lib/` 外的内容。
3. **删除旧结构文件**：`zcode/hosts/*.mjs`（`index.mjs` 除外）、旧
   `zcode/scripts/request-budget.mjs`、旧 `memory-plugin-shared/lib/*.mjs` 与
   `MANIFEST`（1.0.1 只剩 `install/`）。
4. `openviking.integration.json` 上游已是纯模板（无机器信息），原样保留；
   安装服务以 `openvikingService.ts` 的 `INTEGRATION_VERSION` 常量保持版本对齐
   （当前 `1.0.10`）。
5. 同步后更新 `third-party/copied-components.json` 的 referenceRevision/importRevision
   与 provenance（release / integration 版本）。
6. **重新应用本 fork 修改**：`zcode/hosts/zcode/host.mjs` 的 `locate()` 带
   `Modified by ZCode:` 段落（yazcode 数据根 `~/.yazcode` + `OPENVIKING_TRANSCRIPT_ROOT`
   注入 + `~/.zcode` 回退，issue #61；home 解析复用上游 `userHome()`，Windows 走 `USERPROFILE`）。
   整体覆盖上游文件后必须补回，并保持
   `copied-components.modifiedFiles` 登记一致；否则工具轨迹会再次丢失。
7. 校验无本机绝对路径、地址与凭据残留；`node scripts/check-vendor-openviking.mjs`
   先跑**入口闭包结构守卫**（从 `zcode/scripts/hook.mjs`、`zcode/scripts/uri-guard.mjs`、
   `zcode/servers/mcp-proxy.mjs`、`zcode/hosts/zcode/host.mjs`、
   `zcode/scripts/ov-memory-doctor.mjs` 传递解析相对 import，断链即 fail），再按
   integration 版本在 latest release 与 main HEAD 间选比对基准、均不匹配回退 recorded
   基线全量比对（issue #43 决策 b + #49 baseline 回退）。比对对
   `copied-components.modifiedFiles` 登记的本地修改豁免 M（仍校验上游存在，D 照报）
   ——**0 漂移才绿，真实漂移必报**。

## 为什么 vendor 而不是运行时下载

- 办公机常年处于零信任内网，运行时下载多半不可达
- 离线可用的确定性优于「永远最新」

代价是 OpenViking 上游更新需要手工同步本目录。

## 结构

```
zcode/                      → <OPENVIKING_HOME>/agent-integrations/zcode/
  plugin.json               upstream 插件清单（1.0.10）
  scripts/hook.mjs          4 个事件的统一入口
  scripts/uri-guard.mjs     viking:// 路径守卫
  scripts/ov-memory-doctor.mjs  运行时体检
  servers/mcp-proxy.mjs     stdio MCP 代理
  hosts/index.mjs           host 动态加载器（按 client id）
  hosts/zcode/host.mjs      zcode host 适配（含本 fork 的 locate() 数据根适配）
  hosts/zcode/decode.mjs    rollout 解码
  hosts/zcode/hooks.json    hook 模板
  hosts/zcode/openviking.integration.json
  hosts/zcode/fixtures/     上游 decode/emit/read 夹具
  lib/*.mjs                 共享运行时（recall / capture / credentials / …）
  lib/flow/*.mjs            采集/提交/召回流水线
  lib/server-features.json  服务端能力清单

memory-plugin-shared/lib/   → <OPENVIKING_HOME>/agent-integrations/memory-plugin-shared/lib/
  install/                  官方 host-json-config.mjs 等安装辅助
```

`zcode/scripts`、`zcode/servers`、`zcode/hosts/zcode` 通过 `../lib/*` /
`../../lib/*` 引用同一插件根内的共享运行时，`zcode/` 目录必须整体部署。

## 本 fork 修改

- `zcode/hosts/zcode/host.mjs` 的 `locate()`（issue #61）：上游按官方 ZCode 的
  `~/.zcode/cli/rollout` 查找 rollout；yazcode 改读
  `OPENVIKING_TRANSCRIPT_ROOT`（安装服务注入 `{dataBaseDir}/.yazcode/cli/rollout`），
  再回退 `~/.yazcode` 与官方 `~/.zcode`。行内 `Modified by ZCode:` 声明 + 台账
  `modifiedFiles` 登记；漂移门禁对该登记项豁免 M。

除该文件外，vendor 内容与上游逐字节一致（裁剪项见上）。

## 与官方安装器的差异

官方 `install.sh` 渲染的 hook 命令是 POSIX 内联赋值（`VAR='v' node script.mjs`），
Windows shell 不支持。yazcode 的安装服务把配置里的 hook 命令按平台渲染：
Windows 为 `set "VAR=v" && node script.mjs`（仅 set 链用 `&&`，脚本与其参数用空格
分隔），Linux/macOS 保留 POSIX 原式（issue #53）。`hooks.json` 模板里的
`__OPENVIKING_PLUGIN_ROOT__` 指向 `zcode/` 自身，`__OPENVIKING_CLIENT_ID__` 由安装
服务替换为 `zcode`。
