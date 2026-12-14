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
  recordSendClick(...args: unknown[]): void;
  resetComposerInputStart(...args: unknown[]): void;
  recordComposerInputStart(...args: unknown[]): void;
  recordComposerFocus(...args: unknown[]): void;
  recordComposerFocusClick(...args: unknown[]): void;
  reportVisibleChatError(...args: unknown[]): void;
}

export function buildConversationRewindTelemetryEvent(..._args: unknown[]): null {
  return null;
}

/** 出站遥测已剥离：回退目标与 ack 结算保持空实现。 */
export function resolveConversationRewindTarget(..._args: unknown[]): any {
  return undefined;
}

export function resolveSendAckSettlement(..._args: unknown[]): any {
  return undefined;
}

/** 出站遥测已剥离：会话遥测 pane attachment 类型占位。 */
export interface ConversationTelemetryPaneAttachment {
  dispose(): void;
}
