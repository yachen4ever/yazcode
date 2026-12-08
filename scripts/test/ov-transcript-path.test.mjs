import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import zcodeHost from "../../vendor/openviking/zcode/hosts/zcode/host.mjs";

// issue #61：vendored zcode host 的 locate() 默认按官方 ZCode 的 ~/.zcode 找
// rollout，yazcode 的数据根是 ~/.yazcode，工具轨迹从未被读到。本守卫钉死
// 「yazcode 数据根优先 + OPENVIKING_TRANSCRIPT_ROOT 注入 + ~/.zcode 回退」。
// 同时验证 decode 能产出 tool_use/tool_result（落库链的上游能力未被截断）。

const ENV_KEYS = ["HOME", "USERPROFILE", "OPENVIKING_TRANSCRIPT_ROOT"];

function snapshotEnv() {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnv(snapshot) {
  for (const key of ENV_KEYS) {
    if (snapshot[key] === undefined) delete process.env[key];
    else process.env[key] = snapshot[key];
  }
}

function createSessionFile(root, sessionId) {
  mkdirSync(root, { recursive: true });
  const file = join(root, `model-io-${sessionId}.jsonl`);
  writeFileSync(file, `${JSON.stringify({ type: "model_io", turnId: sessionId })}\n`);
  return file;
}

test("locate：yazcode 数据根优先，~/.zcode 回退仍可用（issue #61）", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "ov-transcript-"));
  const env = snapshotEnv();
  try {
    const home = join(sandbox, "home");
    const yazcodeRoot = join(home, ".yazcode", "cli", "rollout");
    const legacyRoot = join(home, ".zcode", "cli", "rollout");
    const yazcodeFile = createSessionFile(yazcodeRoot, "sess-yazcode");
    const legacyFile = createSessionFile(legacyRoot, "sess-legacy");

    process.env.HOME = home;
    delete process.env.USERPROFILE;
    delete process.env.OPENVIKING_TRANSCRIPT_ROOT;

    assert.equal(zcodeHost.locate("sess-yazcode"), yazcodeFile);
    // 官方 ZCode 目录仍可回退（用户同时运行上游客户端）。
    assert.equal(zcodeHost.locate("sess-legacy"), legacyFile);
    // 没有任何候选文件时返回首选路径（读取侧按 optional transcript 处理缺失）。
    assert.equal(
      zcodeHost.locate("sess-missing"),
      join(yazcodeRoot, "model-io-sess-missing.jsonl"),
    );
    assert.equal(zcodeHost.locate(""), null);
  } finally {
    restoreEnv(env);
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test("locate：OPENVIKING_TRANSCRIPT_ROOT 注入优先于 HOME 候选", () => {
  const sandbox = mkdtempSync(join(tmpdir(), "ov-transcript-"));
  const env = snapshotEnv();
  try {
    const home = join(sandbox, "home");
    const injectedRoot = join(sandbox, "custom-data", ".yazcode", "cli", "rollout");
    const injectedFile = createSessionFile(injectedRoot, "sess-shared");
    // 同一 session 在默认 HOME 候选下也有文件；注入根必须胜出。
    createSessionFile(join(home, ".yazcode", "cli", "rollout"), "sess-shared");

    process.env.HOME = home;
    delete process.env.USERPROFILE;
    process.env.OPENVIKING_TRANSCRIPT_ROOT = injectedRoot;

    assert.equal(zcodeHost.locate("sess-shared"), injectedFile);
  } finally {
    restoreEnv(env);
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test("decode：含 toolCalls 的 rollout 产出 tool_use/tool_result 轨迹", () => {
  const records = [
    {
      type: "model_io",
      querySource: "main_turn",
      turnId: "turn-1",
      request: {
        messages: [
          { role: "user", content: "列出当前目录" },
          { role: "assistant", content: "我来执行。" },
        ],
      },
      response: {
        text: "我来执行。",
        toolCalls: [{ id: "call-1", name: "Bash", input: { command: "ls" } }],
      },
    },
    {
      type: "model_io",
      querySource: "main_turn",
      turnId: "turn-1",
      request: {
        messages: [
          { role: "user", content: "列出当前目录" },
          { role: "assistant", content: "我来执行。" },
          { role: "tool", toolCallId: "call-1", toolName: "Bash", content: "bin\netc\n" },
        ],
      },
      response: { text: "当前目录包含 bin 与 etc。" },
    },
  ];
  const text = `${records.map((record) => JSON.stringify(record)).join("\n")}\n`;
  const decoded = zcodeHost.decode({ text, cursor: null, notes: [], payload: {} });
  const assistant = decoded.turns.find((turn) => turn.role === "assistant");
  assert.ok(assistant, "decode 应产出 assistant turn");
  const blocks = assistant.payload?.content ?? [];
  assert.ok(
    blocks.some(
      (block) => block.type === "tool_use" && block.id === "call-1" && block.name === "Bash",
    ),
    `turn 应含 Bash tool_use 块: ${JSON.stringify(blocks)}`,
  );
  assert.ok(
    blocks.some((block) => block.type === "tool_result" && block.tool_use_id === "call-1"),
    `turn 应含 call-1 的 tool_result 块: ${JSON.stringify(blocks)}`,
  );
});
