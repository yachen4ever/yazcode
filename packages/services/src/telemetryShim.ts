/**
 * 出站遥测剥离后的本地类型/上下文占位。
 * 插件生命周期与 UI 工具调用的观测代码保留结构，但不再有上报依赖（Host 不注入 reporter）。
 */
export interface RendererTelemetryEventPayload {
  elementName: string;
  eventRegion: string;
  eventType: string;
  context?: Record<string, unknown>;
  eventExtraDetail?: Record<string, string>;
}

export function collectTelemetryRendererContext(): Record<string, unknown> {
  return {};
}

export function resolveWorkspaceTelemetryDetail(_workspace?: {
  workspaceIdentity?: string | null;
  remoteSessionId?: string | null;
}): Record<string, string> {
  return {};
}
