import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { classifyDatabaseStartupError } from "@zcode/shared";
import {
  checkTasksIndexIntegrity,
  hasTasksIndexWalFrames,
  isNativeTasksStorageCorruption,
} from "../src/project-storage/startup-integrity.js";
import { verifyTasksIndexStorageIntegrity } from "../src/project-storage/startup.js";

async function tempDir(prefix: string) {
  return mkdtemp(join(tmpdir(), prefix));
}

function createTasksDatabase(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE tasks (
      workspace_key TEXT NOT NULL,
      task_id TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      archived INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0,
      pinned INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (workspace_key, task_id)
    );
    CREATE INDEX idx_tasks_workspace_archived_updated
      ON tasks(workspace_key, archived, updated_at DESC) WHERE deleted = 0;
  `);
  db.prepare(
    "INSERT INTO tasks(workspace_key, task_id, title, archived, updated_at) VALUES (?, ?, ?, 0, 1)",
  ).run("workspace-a", "task-1", "preserve me");
  return db;
}

type CorruptTarget = "index" | "main-table" | "unknown-index";

async function corruptRootPage(path: string, target: CorruptTarget) {
  const db = new DatabaseSync(path);
  try {
    if (target === "unknown-index") {
      db.exec("CREATE INDEX idx_runtime_unknown ON tasks(title)");
    }
    const objectName =
      target === "index"
        ? "idx_tasks_workspace_archived_updated"
        : target === "main-table"
          ? "tasks"
          : "idx_runtime_unknown";
    const root = db.prepare("SELECT rootpage FROM sqlite_schema WHERE name = ?").get(objectName);
    const pageSize = Number(db.prepare("PRAGMA page_size").get()?.page_size);
    assert.ok(Number(root?.rootpage) > 1);
    assert.ok(pageSize > 0);
    const checkpoint = db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
    assert.equal(checkpoint?.busy, 0);
    const pageOffset = (Number(root?.rootpage) - 1) * pageSize;
    db.close();
    const file = await open(path, "r+");
    try {
      const header = Buffer.alloc(8);
      const read = await file.read(header, 0, header.length, pageOffset);
      assert.equal(read.bytesRead, header.length);
      if (target === "main-table") {
        assert.ok([0x05, 0x0d].includes(header[0] ?? -1));
        header[0] = 0;
      } else {
        assert.equal(header[0], 0x0a);
        header.fill(0, 1);
        header.writeUInt16BE(pageSize % 65536, 5);
      }
      const written = await file.write(header, 0, header.length, pageOffset);
      assert.equal(written.bytesWritten, header.length);
    } finally {
      await file.close();
    }
    return;
  } catch (error) {
    try {
      db.close();
    } catch {
      // already closed
    }
    throw error;
  }
}

function readTaskTitle(path: string): string | undefined {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return (
      db.prepare("SELECT title FROM tasks WHERE task_id = 'task-1'").get() as
        | { title: string }
        | undefined
    )?.title;
  } finally {
    db.close();
  }
}

test("checkTasksIndexIntegrity rebuilds only a known missing secondary index and preserves rows", async () => {
  const dir = await tempDir("yazcode-startup-integrity-");
  const path = join(dir, "tasks-index.sqlite");
  try {
    createTasksDatabase(path).close();
    await corruptRootPage(path, "index");
    const damaged = new DatabaseSync(path, { readOnly: true });
    try {
      const diagnostics = damaged
        .prepare("PRAGMA integrity_check")
        .all()
        .map((row) => row.integrity_check as string);
      assert.ok(
        diagnostics.some((line) =>
          /^row \d+ missing from index idx_tasks_workspace_archived_updated$/.test(line),
        ),
      );
    } finally {
      damaged.close();
    }

    const repaired = await verifyTasksIndexStorageIntegrity(path, () => undefined);
    assert.equal(repaired, true);
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      assert.equal(
        (db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined)
          ?.integrity_check,
        "ok",
      );
    } finally {
      db.close();
    }
    assert.equal(readTaskTitle(path), "preserve me");
    assert.equal(await verifyTasksIndexStorageIntegrity(path, () => undefined), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("main-table b-tree damage fails closed without replacing the database", async () => {
  const dir = await tempDir("yazcode-startup-integrity-");
  const path = join(dir, "tasks-index.sqlite");
  try {
    createTasksDatabase(path).close();
    await corruptRootPage(path, "main-table");
    await assert.rejects(
      verifyTasksIndexStorageIntegrity(path, () => undefined),
      (error: unknown) =>
        /malformed/.test(String(error)) && classifyDatabaseStartupError(error) === "corrupt",
    );
    await assert.rejects(async () => readTaskTitle(path), /malformed/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("unknown secondary index corruption is rejected without touching business rows", async () => {
  const dir = await tempDir("yazcode-startup-integrity-");
  const path = join(dir, "tasks-index.sqlite");
  try {
    createTasksDatabase(path).close();
    await corruptRootPage(path, "unknown-index");
    await assert.rejects(
      verifyTasksIndexStorageIntegrity(path, () => undefined),
      (error: unknown) => (error as { kind?: string }).kind === "corrupt",
    );
    assert.equal(readTaskTitle(path), "preserve me");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("checkTasksIndexIntegrity rejects an empty page_count database", () => {
  const db = new DatabaseSync(":memory:");
  try {
    assert.throws(
      () => checkTasksIndexIntegrity(db),
      (error: unknown) => (error as { kind?: string }).kind === "corrupt",
    );
  } finally {
    db.close();
  }
});

test("hasTasksIndexWalFrames detects header/frame boundaries without opening SQLite", async () => {
  const dir = await tempDir("yazcode-startup-wal-");
  try {
    const path = join(dir, "tasks-index.sqlite");
    assert.equal(await hasTasksIndexWalFrames(path), false);

    await writeFile(path, "main");
    assert.equal(await hasTasksIndexWalFrames(path), false);

    await writeFile(`${path}-wal`, Buffer.alloc(32));
    assert.equal(await hasTasksIndexWalFrames(path), false);

    const pageSize = 4096;
    const header = Buffer.alloc(32);
    header.writeUInt32BE(pageSize, 8);
    await writeFile(`${path}-wal`, header);
    assert.equal(await hasTasksIndexWalFrames(path), false);

    const frame = Buffer.alloc(24 + pageSize);
    await writeFile(`${path}-wal`, Buffer.concat([header, frame]));
    assert.equal(await hasTasksIndexWalFrames(path), true);

    const malformed = Buffer.alloc(64);
    malformed.writeUInt32BE(123, 8);
    await writeFile(`${path}-wal`, malformed);
    assert.equal(await hasTasksIndexWalFrames(path), true);

    await rm(path);
    await assert.rejects(
      hasTasksIndexWalFrames(path),
      (error: unknown) => (error as { kind?: string }).kind === "open_failed",
    );

    await writeFile(path, Buffer.alloc(0));
    await assert.rejects(
      hasTasksIndexWalFrames(path),
      (error: unknown) => (error as { kind?: string }).kind === "corrupt",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("isNativeTasksStorageCorruption follows cause chains for SQLITE_CORRUPT/NOTADB only", () => {
  assert.equal(isNativeTasksStorageCorruption({ errcode: 11 }), true);
  assert.equal(isNativeTasksStorageCorruption({ errcode: 26 }), true);
  assert.equal(
    isNativeTasksStorageCorruption({ message: "outer", cause: { cause: { errcode: 11 } } }),
    true,
  );
  assert.equal(isNativeTasksStorageCorruption({ errcode: 5 }), false);
  assert.equal(isNativeTasksStorageCorruption(new Error("plain")), false);
  const cyclic: { cause?: unknown } = {};
  cyclic.cause = cyclic;
  assert.equal(isNativeTasksStorageCorruption(cyclic), false);
});
