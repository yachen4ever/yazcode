/**
 * 出站遥测已剥离：保留原模块入口与签名，调用点只做本地 no-op。
 * 新代码不得再依赖本模块上报；真正的本地诊断请走 packages/ui/src/logger.ts。
 */
export async function reportAppTelemetryEvent(..._args: unknown[]): Promise<void> {}

export function useInterfaceModeTelemetry(..._args: unknown[]): void {}

export function useSetInterfaceModeWithTelemetry(
  ..._args: unknown[]
): (mode: string, ...rest: unknown[]) => Promise<void> {
  return async () => {};
}

export function toTelemetryUiMode(mode: string): string {
  return mode;
}

/** 预设 Provider 的遥测标签已剥离：返回 undefined，调用方按无标签处理。 */
export function resolvePresetModelProviderTelemetryLabel(..._args: unknown[]): undefined {
  return undefined;
}
