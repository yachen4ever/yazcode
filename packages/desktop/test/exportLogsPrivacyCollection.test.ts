import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import yauzl from "yauzl";

function readZipEntries(archivePath: string): Promise<Map<string, string>> {
  return new Promise((resolve, reject) => {
    yauzl.open(archivePath, { lazyEntries: true }, (openError, zip) => {
      if (openError || !zip) return reject(openError ?? new Error("无法打开归档"));
      const entries = new Map<string, string>();
      zip.on("error", reject);
      zip.on("end", () => resolve(entries));
      zip.on("entry", (entry: yauzl.Entry) => {
        if (entry.fileName.endsWith("/")) {
          zip.readEntry();
          return;
        }
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) return reject(streamError ?? new Error("无法读取条目"));
          const chunks: Buffer[] = [];
          stream.on("data", (chunk: Buffer) => chunks.push(chunk));
          stream.on("error", reject);
          stream.on("end", () => {
            entries.set(entry.fileName, Buffer.concat(chunks).toString("utf8"));
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

async function writeFixtureFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, "utf8");
}

test("导出/反馈归档统一采集 ~/.yazcode 并应用共享脱敏（含 model-io 严格规则）", async () => {
  const root = await mkdtemp(join(tmpdir(), "yazcode-export-logs-"));
  const originalEnv = {
    HOME: process.env.HOME,
    ZCODE_DATA_BASE_DIR: process.env.ZCODE_DATA_BASE_DIR,
    YAZCODE_DATA_BASE_DIR: process.env.YAZCODE_DATA_BASE_DIR,
  };
  process.env.HOME = root;
  process.env.ZCODE_DATA_BASE_DIR = root;
  process.env.YAZCODE_DATA_BASE_DIR = root;
  try {
    const dataDir = join(root, ".yazcode", "v2");
    const cliDir = join(root, ".yazcode", "cli");
    const rawMessage = "provider request ok";
    const modelOriginal = "MODEL_IO_ORIGINAL_SECRET";
    await writeFixtureFile(
      join(cliDir, "log", "cli.jsonl"),
      `${JSON.stringify({
        message: rawMessage,
        usageInputTokens: 812345,
        password: 123456,
        hasAccessToken: false,
        token: null,
      })}\n`,
    );
    await writeFixtureFile(
      join(cliDir, "rollout", "model-io-1.jsonl"),
      `${JSON.stringify({
        type: "request",
        messages: [{ role: "user", content: modelOriginal }],
        usageInputTokens: 42,
      })}\n`,
    );
    await writeFixtureFile(
      join(cliDir, "config.json"),
      JSON.stringify({
        model: "glm-test",
        apiKey: "sk-config-secret",
        maxOutputTokens: 32000,
        hasAccessToken: false,
      }),
    );
    await writeFixtureFile(
      join(cliDir, "memory-diagnostics", "memory-1-123e4567-e89b-12d3-a456-426614174000.jsonl"),
      `${JSON.stringify({ event: "sample", allocations: [] })}\n`,
    );
    await writeFixtureFile(
      join(root, ".yazcode", "computer-use", "run", "helper-1.exit.log"),
      "[info] helper ok C:\\Users\\alice\\secret.txt\n",
    );
    // 同目录非白名单 broker 凭据不能随归档带出。
    await writeFixtureFile(
      join(root, ".yazcode", "computer-use", "run", ".tokens"),
      "broker-secret-token\n",
    );
    await writeFixtureFile(join(dataDir, "logs", "app.log"), "[info] app log line\n");

    const { createFeedbackLogArchiveFromExportLogs, createLogArchiveArtifacts, exportLogs } =
      await import("../src/main/exportLogs.js");

    const artifacts = await createLogArchiveArtifacts(dataDir);
    const artifactPaths = artifacts.files.map((file) => file.archivePath);
    for (const expected of [
      "logs/app.log",
      ".yazcode/cli/log/cli.jsonl",
      ".yazcode/cli/rollout/model-io-1.jsonl",
      ".yazcode/cli/config.json",
      ".yazcode/cli/memory-diagnostics/memory-1-123e4567-e89b-12d3-a456-426614174000.jsonl",
      ".yazcode/computer-use/run/helper-1.exit.log",
    ]) {
      assert.ok(
        artifactPaths.includes(expected),
        `缺少归档条目 ${expected}: ${artifactPaths.join(", ")}`,
      );
    }
    assert.ok(!artifactPaths.some((path) => path.startsWith(".zcode/")));
    assert.ok(!artifactPaths.some((path) => path.endsWith("/.tokens")));

    const exported = await exportLogs({
      getZCodeDataDir: () => dataDir,
      getExportLogDir: () => join(root, "export-log"),
      getExportLogStageDir: () => join(root, "export-log-stage"),
      showItemInFolder: async () => {},
    });
    assert.equal(exported.success, true, exported.error);
    assert.ok(exported.path);
    const manualEntries = await readZipEntries(exported.path);
    assert.ok(manualEntries.has(".yazcode/cli/log/cli.jsonl"));
    assert.ok(![...manualEntries.keys()].some((name) => name.startsWith(".zcode/")));
    const manualCli = JSON.parse(manualEntries.get(".yazcode/cli/log/cli.jsonl")!.trim()) as Record<
      string,
      unknown
    >;
    assert.equal(manualCli.message, rawMessage);
    assert.equal(manualCli.usageInputTokens, 812345);
    assert.equal(manualCli.password, "***REDACTED***");
    assert.equal(manualCli.hasAccessToken, false);
    assert.equal(manualCli.token, null);
    const manualAll = [...manualEntries.values()].join("\n");
    assert.ok(!manualAll.includes("123456"));
    assert.ok(!manualAll.includes("broker-secret-token"));

    const feedback = await createFeedbackLogArchiveFromExportLogs(dataDir, {
      outputRootDir: join(root, "feedback-log"),
    });
    const feedbackEntries = await readZipEntries(feedback.path);
    const feedbackNames = [...feedbackEntries.keys()];
    assert.ok(feedbackNames.includes(".yazcode/cli/log/cli.jsonl"));
    assert.ok(feedbackNames.includes(".yazcode/cli/rollout/model-io-1.jsonl"));
    assert.ok(feedbackNames.includes(".yazcode/cli/config.json"));
    assert.ok(feedbackNames.includes(".yazcode/computer-use/run/helper-1.exit.log"));
    assert.ok(!feedbackNames.some((name) => name.startsWith(".zcode/")));
    assert.ok(!feedbackNames.some((name) => name.endsWith("/.tokens")));
    const feedbackCli = JSON.parse(
      feedbackEntries.get(".yazcode/cli/log/cli.jsonl")!.trim(),
    ) as Record<string, unknown>;
    assert.equal(feedbackCli.message, rawMessage);
    assert.equal(feedbackCli.usageInputTokens, 812345);
    assert.equal(feedbackCli.password, "***REDACTED***");
    assert.equal(feedbackCli.hasAccessToken, false);
    assert.equal(feedbackCli.token, null);
    const feedbackAll = [...feedbackEntries.values()].join("\n");
    assert.ok(!feedbackAll.includes(modelOriginal), "model-io 原文必须按严格规则删除");
    assert.ok(!feedbackAll.includes("sk-config-secret"));
    assert.ok(!feedbackAll.includes("broker-secret-token"));
    assert.ok(feedbackAll.includes("[USER_PATH]"));
  } finally {
    if (originalEnv.HOME === undefined) delete process.env.HOME;
    else process.env.HOME = originalEnv.HOME;
    if (originalEnv.ZCODE_DATA_BASE_DIR === undefined) delete process.env.ZCODE_DATA_BASE_DIR;
    else process.env.ZCODE_DATA_BASE_DIR = originalEnv.ZCODE_DATA_BASE_DIR;
    if (originalEnv.YAZCODE_DATA_BASE_DIR === undefined) delete process.env.YAZCODE_DATA_BASE_DIR;
    else process.env.YAZCODE_DATA_BASE_DIR = originalEnv.YAZCODE_DATA_BASE_DIR;
    await rm(root, { recursive: true, force: true });
  }
});
