import assert from "node:assert/strict";
import test from "node:test";
import {
  isTokenCountKeyName,
  redactDiagnosticLogText,
  redactFeedbackText,
  sanitizeSensitiveLogChunk,
} from "@zcode/shared";

const LOG_REDACTED = "***REDACTED***";
const FEEDBACK_REDACTED = "[REDACTED]";

test("私钥缺 END 只删本行，不吞后续日志；有 END 删到 END（三入口共用有界规则）", () => {
  const withoutEnd = [
    "before",
    "-----BEGIN PRIVATE KEY-----",
    "FAKE-KEY-BODY",
    "after-1",
    "after-2",
  ].join("\n");
  const expectedManualWithoutEnd = [
    "before",
    LOG_REDACTED,
    "FAKE-KEY-BODY",
    "after-1",
    "after-2",
  ].join("\n");
  assert.equal(sanitizeSensitiveLogChunk(withoutEnd), expectedManualWithoutEnd);
  assert.equal(redactDiagnosticLogText(withoutEnd), expectedManualWithoutEnd);
  assert.equal(
    redactFeedbackText(withoutEnd),
    ["before", FEEDBACK_REDACTED, "FAKE-KEY-BODY", "after-1", "after-2"].join("\n"),
  );

  const withEnd = [
    "before",
    "-----BEGIN RSA PRIVATE KEY-----",
    "body-a",
    "body-b",
    "-----END RSA PRIVATE KEY-----",
    "after",
  ].join("\n");
  assert.equal(sanitizeSensitiveLogChunk(withEnd), ["before", LOG_REDACTED, "after"].join("\n"));
  assert.equal(redactDiagnosticLogText(withEnd), ["before", LOG_REDACTED, "after"].join("\n"));
  assert.equal(redactFeedbackText(withEnd), ["before", FEEDBACK_REDACTED, "after"].join("\n"));
});

test("已解析 JSON 保留敏感键下的布尔与 null，文本仍按键名删除", () => {
  const json = JSON.stringify({ hasAccessToken: false, token: null, password: 123456 });
  assert.equal(
    sanitizeSensitiveLogChunk(json),
    `{"hasAccessToken":false,"token":null,"password":"${LOG_REDACTED}"}`,
  );
  assert.equal(
    redactDiagnosticLogText(json),
    `{"hasAccessToken":false,"token":null,"password":"${LOG_REDACTED}"}`,
  );
  assert.equal(
    redactFeedbackText(json),
    `{"hasAccessToken":false,"token":null,"password":"${FEEDBACK_REDACTED}"}`,
  );
  // 文本看不到值边界：`password=true}...` 必须连后面的凭据一起删。
  for (const result of [
    sanitizeSensitiveLogChunk("password=true}sk-raw-secret"),
    redactDiagnosticLogText("password=true}sk-raw-secret"),
  ]) {
    assert.equal(result, `password=${LOG_REDACTED}`);
  }
  const feedbackText = redactFeedbackText("password=true}sk-raw-secret");
  assert.ok(!feedbackText.includes("sk-raw-secret"));
  assert.equal(feedbackText, "password=[REDACTED]");
  // 文本里的布尔语义不享受 JSON 的结构化豁免。
  assert.equal(sanitizeSensitiveLogChunk("hasAccessToken=false"), `hasAccessToken=${LOG_REDACTED}`);
  assert.equal(redactFeedbackText("hasAccessToken=false"), "hasAccessToken=[REDACTED]");
});

test("嵌套 JSON 按结构脱敏，重写行保留大整数与原始数字字面量", () => {
  const input =
    '{"requestId":9223372036854775807,"ts":1.50,"nested":"{\\"api_key\\":\\"nested-secret\\"}","plain":1}';
  const output = sanitizeSensitiveLogChunk(input);
  assert.equal(
    output,
    `{"requestId":9223372036854775807,"ts":1.50,"nested":"{\\"api_key\\":\\"${LOG_REDACTED}\\"}","plain":1}`,
  );
  assert.ok(!output.includes("nested-secret"));
  // 超过 2^53 的整数与 `1.50` 不因重新序列化改写；嵌套 JSON 可解析。
  const parsed = JSON.parse(output) as { ts: number; nested: string };
  assert.equal(parsed.ts, 1.5);
  assert.deepEqual(JSON.parse(parsed.nested), { api_key: LOG_REDACTED });
});

test("计数键白名单只放行逐个列出的模型用量/预算字段，敏感 *Tokens 仍脱敏", () => {
  for (const key of [
    "usageInputTokens",
    "providerBaseTokenCount",
    "estimatedTokenCount",
    "inputTokenDetails",
    "noCacheTokens",
    "cacheReadTokens",
    "maxOutputTokens",
    "cache_read_input_tokens",
    "token_count",
  ]) {
    assert.equal(isTokenCountKeyName(key), true, key);
  }
  for (const key of [
    "refreshTokens",
    "access_tokens",
    "session_tokens",
    "refresh_tokens",
    "public_key",
    "tokenizer",
    "author",
    "build_snapshot",
  ]) {
    assert.equal(isTokenCountKeyName(key), false, key);
  }
  const line = JSON.stringify({
    usageInputTokens: 812345,
    providerBaseTokenCount: 230001,
    estimatedTokenCount: 24000,
    inputTokenDetails: { noCacheTokens: 14345, cacheReadTokens: 798000 },
    refreshTokens: 123456,
    access_tokens: 123456,
  });
  assert.equal(
    sanitizeSensitiveLogChunk(line),
    '{"usageInputTokens":812345,"providerBaseTokenCount":230001,"estimatedTokenCount":24000,"inputTokenDetails":{"noCacheTokens":14345,"cacheReadTokens":798000},"refreshTokens":"***REDACTED***","access_tokens":"***REDACTED***"}',
  );
  assert.deepEqual(JSON.parse(redactDiagnosticLogText(line)), {
    usageInputTokens: 812345,
    providerBaseTokenCount: 230001,
    estimatedTokenCount: 24000,
    inputTokenDetails: { noCacheTokens: 14345, cacheReadTokens: 798000 },
    refreshTokens: LOG_REDACTED,
    access_tokens: LOG_REDACTED,
  });
});

test("敏感键下的数字口令仍删除（含数组元素）", () => {
  const input = '{"password":123456,"token":[123456]}';
  assert.equal(
    sanitizeSensitiveLogChunk(input),
    `{"password":"${LOG_REDACTED}","token":["${LOG_REDACTED}"]}`,
  );
  assert.equal(
    redactDiagnosticLogText(input),
    `{"password":"${LOG_REDACTED}","token":["${LOG_REDACTED}"]}`,
  );
  const feedback = redactFeedbackText(input);
  assert.ok(!feedback.includes("123456"));
  assert.equal(feedback, `{"password":"${FEEDBACK_REDACTED}","token":"${FEEDBACK_REDACTED}"}`);
});

test("model-io 保持严格规则：正文字段/邮箱整值删除，布尔/null 与计数键保留", () => {
  const input = JSON.stringify({
    type: "request",
    model: "glm",
    messages: [{ role: "user", content: "model-original" }],
    request: { api_key: "sk-raw-secret" },
    email: "dev@example.com",
    url: "https://api.example.com/v1/secret-reset/token-123?access_token=token-456",
    password: "pw",
    hasAccessToken: false,
    token: null,
    usageInputTokens: 812345,
  });
  const output = redactFeedbackText(input, { diagnostic: true });
  assert.ok(!output.includes("model-original"));
  assert.ok(!output.includes("sk-raw-secret"));
  assert.ok(!output.includes("dev@example.com"));
  assert.ok(!output.includes("secret-reset"));
  assert.ok(!output.includes("token-456"));
  const parsed = JSON.parse(output) as Record<string, unknown>;
  assert.equal(parsed.messages, FEEDBACK_REDACTED);
  assert.equal(parsed.request, FEEDBACK_REDACTED);
  assert.equal(parsed.email, "[EMAIL]");
  assert.equal(parsed.password, FEEDBACK_REDACTED);
  assert.equal(parsed.hasAccessToken, false);
  assert.equal(parsed.token, null);
  assert.equal(parsed.usageInputTokens, 812345);
  assert.match(String(parsed.url), /^https:\/\/api\.example\.com\/\[REDACTED\]$/);
});

test("上传日志脱敏保留日志行/正文/URL 路径，同时删行中赋值与用户目录（含 Windows 转义路径）", () => {
  const jsonLine = JSON.stringify({
    message: "provider request",
    data: { url: "https://api.example.com/v1/chat?access_token=secret-token&page=2" },
    password: 123456,
    hasAccessToken: false,
    token: null,
  });
  assert.equal(
    redactDiagnosticLogText(jsonLine),
    '{"message":"provider request","data":{"url":"https://api.example.com/v1/chat?access_token=***REDACTED***&page=2"},"password":"***REDACTED***","hasAccessToken":false,"token":null}',
  );
  assert.equal(
    redactDiagnosticLogText("[info] login password=hunter2 ok\n[info] path /Users/alice/file.txt"),
    "[info] login password=***REDACTED*** ok\n[info] path [USER_PATH]",
  );
  // 手动导出只认行首赋值，不删行中赋值与用户目录（两入口保持既定差异）。
  assert.equal(
    sanitizeSensitiveLogChunk("[info] login password=hunter2 ok"),
    "[info] login password=hunter2 ok",
  );
  assert.equal(
    redactDiagnosticLogText(
      "[info] C:\\Users\\alice\\.yazcode\\cli\\log and C:\\\\Users\\\\bob\\\\file.txt ok",
    ),
    "[info] [USER_PATH] and [USER_PATH] ok",
  );
});
