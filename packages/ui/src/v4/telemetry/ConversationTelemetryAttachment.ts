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
