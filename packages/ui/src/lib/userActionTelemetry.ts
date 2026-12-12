/**
 * 用户操作埋点已剥离：保留原入口签名，调用方只执行本地 operation。
 * 新代码不要依赖本模块上报；需要本地诊断请使用 packages/ui/src/logger.ts。
 */
export async function runUserActionAsync<T>(input: {
  operation: () => Promise<T> | T;
  [key: string]: unknown;
}): Promise<T> {
  return input.operation();
}

export function runUserAction<T>(input: { operation: () => T; [key: string]: unknown }): T {
  return input.operation();
}

/** 设置页操作埋点入口；参数中的 featureId/action/completed 等仅保留结构，不上报。 */
export async function runSettingsActionAsync<T>(input: {
  operation: () => Promise<T> | T;
  [key: string]: unknown;
}): Promise<T> {
  return input.operation();
}

/** 用户操作结果/触发器的结构类型；上报已剥离，仅保留调用方类型约束。 */
export type UserActionTrigger = string;

export interface UserActionResult {
  resultSource?: string;
  valueAfter?: string;
  [key: string]: unknown;
}

export interface UserActionHandle {
  complete(...args: unknown[]): void;
  fail(...args: unknown[]): void;
  reject(...args: unknown[]): void;
  noop(...args: unknown[]): void;
  cancel(...args: unknown[]): void;
}

export function startUserAction(..._args: unknown[]): UserActionHandle {
  return { complete() {}, fail() {}, reject() {}, noop() {}, cancel() {} };
}
