/** 本地操作执行器：保留原调用结构，只执行 operation，不做任何上报。 */
export async function runLocalActionAsync<T>(input: {
  operation: () => Promise<T> | T;
  [key: string]: unknown;
}): Promise<T> {
  return input.operation();
}

export function runLocalAction<T>(input: { operation: () => T; [key: string]: unknown }): T {
  return input.operation();
}

/** 设置页操作埋点入口；参数中的 featureId/action/completed 等仅保留结构，不上报。 */
export async function runSettingsActionAsync<T>(input: {
  operation: () => Promise<T> | T;
  [key: string]: unknown;
}): Promise<T> {
  return input.operation();
}

/** 操作结果/触发器的结构类型；仅保留调用方类型约束。 */
export type LocalActionTrigger = string;

export interface LocalActionResult {
  resultSource?: string;
  valueAfter?: string;
  [key: string]: unknown;
}

export interface LocalActionHandle {
  complete(...args: unknown[]): void;
  fail(...args: unknown[]): void;
  reject(...args: unknown[]): void;
  noop(...args: unknown[]): void;
  cancel(...args: unknown[]): void;
}

export function beginLocalAction(..._args: unknown[]): LocalActionHandle {
  return { complete() {}, fail() {}, reject() {}, noop() {}, cancel() {} };
}
