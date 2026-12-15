import { Server } from "@modelcontextprotocol/server";
import { type NodeReplRequestMeta, type NodeReplRunResult } from "@zcode/core/repl";
import { type ComputerUseRuntime } from "@zcode/zcode-cua";
import { type NodeReplBrowserBrokerConnection } from "./browser-bridge.js";
import { type NodeReplBrowserBrokerUpstream } from "./call-ledger/contract.js";
import { type NodeReplCuaBrokerConnection } from "./cua-bridge.js";
import { installNodeReplProcessGuards, installNodeReplShutdownTriggers } from "./process-lifecycle.js";
export declare const NODE_REPL_MCP_PROCESS_TITLE = "zcode-node-repl-mcp";
export interface NodeReplExecuteInput {
    code: string;
    requestMeta: NodeReplRequestMeta;
    signal: AbortSignal;
    syncTimeoutMs: number;
    cuaBroker?: NodeReplCuaBrokerConnection;
    browserBroker?: NodeReplBrowserBrokerConnection;
}
export type NodeReplExecutor = (input: NodeReplExecuteInput) => Promise<NodeReplRunResult>;
export interface NodeReplMcpRuntime {
    dispose(): void;
    server: Server;
}
export declare function setNodeReplMcpProcessTitle(target?: {
    title: string;
}): void;
/**
 * 测试与同进程嵌入入口使用同一条执行逻辑；生产 stdio 默认在一次性 Worker 中调用它，
 * 从而连 Node 的模块缓存也随调用一起销毁。
 */
export declare function createInProcessNodeReplExecutor(): NodeReplExecutor;
export declare function createNodeReplMcpRuntime(input?: {
    executeJs?: NodeReplExecutor;
    cuaRuntime?: ComputerUseRuntime;
    /** ZCode 主进程浏览器 broker 的地址和 token；默认从环境变量读取（测试注入假 broker）。 */
    browserBrokerUpstream?: NodeReplBrowserBrokerUpstream;
}): NodeReplMcpRuntime;
export { installNodeReplProcessGuards, installNodeReplShutdownTriggers };
export declare function main(): Promise<void>;
export interface CaptureComputerUseRuntimeOptions {
    /** 测试注入的 driver 模块；生产从 node_modules 解析 @trycua/cua-driver。 */
    driverModule?: unknown;
    platform?: NodeJS.Platform;
}
/**
 * 按平台装配 Computer Use 运行时（docs/specs/computer-use-runtime.md「运行时判定」）：
 * 1. `ZCODE_CUA_DRIVER_SOCKET`（macOS 嵌入 daemon）→ `CuaDriver.connect(socketPath)`；
 * 2. `ZCODE_CUA_DRIVER_EMBEDDED=1` 或 `ZCODE_CUA_PERMISSION_BROKER_SOCKET=in-process`
 *    → 同进程 `CuaDriver.create(undefined)`（Windows/Linux/独立 CLI）；
 * 3. 无相关 env 或仅旧 broker socket → undefined（fail-closed，不注册 CUA bridge）。
 */
export declare function captureComputerUseRuntimeFromEnvironment(env?: NodeJS.ProcessEnv, options?: CaptureComputerUseRuntimeOptions): Promise<ComputerUseRuntime | undefined>;
//# sourceMappingURL=server.d.ts.map