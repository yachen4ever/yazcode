# Spec：远端连接错误阶段分类——安装阶段超时文本

> **来源**：zai-org/ZCode v4.2.0（`82a618d4`）与 ZCodium 审计同步（`5e9a67a`）。
> 本仓只带入错误分类修复，不引入遥测或无关协议改动。

## 背景

远端升级/重启阶段（`restart`）报 `Timed out waiting for Server Core ready` 时，SSH 通道
仍正常，失败属于远端服务启动超时。旧规则仅按文本里的 `timed out` 判为
`remote-connection-timeout`，向导因此提示检查网络，掩盖了安装失败。

## 行为规则

1. 在允许阶段兜底且当前阶段兜底码为 `remote-install-failed`（如 `install`、`restart`）时，
   普通 `timed out` / `timeout` 文本不直接归为 `remote-connection-timeout`，交由阶段兜底
   得到 `remote-install-failed`。
2. `ETIMEDOUT` 仍表示传输超时，任何阶段都保持 `remote-connection-timeout`。
3. preflight 等其他阶段以及已识别的领域错误码、嵌套 cause 的优先级保持原行为不变。

## 状态与接口

纯函数，无状态所有者：
`packages/shared/src/source-server/connectionErrors.ts` 的 `normalizeRemoteConnectionError(error, phase?)`。

## 验收场景

1. `normalizeRemoteConnectionError(new Error("Timed out waiting for Server Core ready"), "restart").code === "remote-install-failed"`。
2. 同文案在 `"install"` 阶段得到 `remote-install-failed`。
3. `new Error("connect ETIMEDOUT 10.0.0.2:22")` 在 `"restart"` 阶段仍为
   `remote-connection-timeout`。
4. preflight 阶段的 `Timed out ...` 仍为 `remote-connection-timeout`。
