export type SessionOpenKind = "cold" | "warm" | "keep_warm";

/** 出站遥测已剥离：会话打开埋点不再上报。 */
export type SessionOpenTrigger = string;

export function setSessionOpenArmsReporter(..._args: unknown[]): void {}
