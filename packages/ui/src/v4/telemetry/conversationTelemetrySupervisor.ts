/** 出站遥测已剥离：保留类型与构造入口，实际不上报。 */
export interface ConversationPromptTelemetrySeed {
  localTtft?: unknown;
  extraDetail?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ConversationTelemetrySupervisor {
  attachForeground(...args: unknown[]): () => void;
  hasPendingSendRenders(): boolean;
  notifyUserInputRendered(...args: unknown[]): void;
  settleSendResult(...args: unknown[]): void;
  acceptPromptSeed(...args: unknown[]): void;
  awaitSendRender(...args: unknown[]): void;
}

export function buildConversationRewindTelemetryEvent(..._args: unknown[]): null {
  return null;
}
