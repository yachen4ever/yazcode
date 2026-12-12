/** Skill 名称进入内部指标前的唯一清洗：只接受有界安全标识，否则记为 unknown。 */
const TELEMETRY_SKILL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,47}$/;
// 凭证形态（sk-…）即便字符合法也不能进入指标；长度上限 48 同时挡住密钥串。
const TELEMETRY_CREDENTIAL_PREFIX = /^sk-/i;

export function sanitizeTelemetrySkillName(value: unknown): string {
  return typeof value === "string" &&
    TELEMETRY_SKILL_NAME_PATTERN.test(value) &&
    !TELEMETRY_CREDENTIAL_PREFIX.test(value)
    ? value
    : "unknown";
}
