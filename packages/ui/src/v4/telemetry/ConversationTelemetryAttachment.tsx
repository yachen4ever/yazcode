import type { ReactNode } from "react";
import type { ConversationTelemetrySupervisor } from "./conversationTelemetrySupervisor.js";

/** 出站遥测已剥离：会话遥测附件不再挂载。 */
export function useScopedConversationTelemetrySupervisor(
  ..._args: unknown[]
): ConversationTelemetrySupervisor | undefined {
  return undefined;
}

export function useScopedConversationTelemetryForegroundEnabled(..._args: unknown[]): boolean {
  return false;
}

/** 出站遥测已剥离：workspace scope 清理与对齐均为 no-op。 */
export function disposeConversationTelemetrySupervisors(): void {}

export function reconcileConversationTelemetryWorkspaceScopes(..._args: unknown[]): void {}

/** 出站遥测已剥离：pane attachment 只渲染子树。 */
export function ConversationTelemetryPaneAttachment({
  children,
}: {
  services?: unknown;
  scope?: unknown;
  children?: ReactNode;
}) {
  return <>{children}</>;
}

