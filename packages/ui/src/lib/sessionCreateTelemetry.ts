/** 出站遥测已剥离：会话创建不再上报，保留入口避免调用点分叉。 */
export function reportSessionCreate(..._args: unknown[]): void {}
