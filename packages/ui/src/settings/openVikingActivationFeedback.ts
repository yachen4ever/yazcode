/**
 * OpenViking 集成反馈的优先级判定（issue #64）。
 *
 * install 只写 CLI 配置，hooks 在 agent 进程创建时快照，当前实例不会热加载；
 * 因此「保存并启用」成功后必须先提示重启，不能被「连接已校验」覆盖掉。
 */
export type OpenVikingFeedbackKind = "error" | "restart-required" | "verified" | "unverified";

export function resolveOpenVikingFeedbackKind(input: {
  error: string | null;
  activated: boolean;
  verified: boolean;
}): OpenVikingFeedbackKind {
  if (input.error) return "error";
  if (input.activated) return "restart-required";
  if (input.verified) return "verified";
  return "unverified";
}
