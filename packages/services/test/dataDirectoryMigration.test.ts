import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  DATA_BASE_DIR_MIGRATION_CORRUPT_ERROR_CODE,
  DATA_BASE_DIR_MIGRATION_SYMLINK_ERROR_CODE,
} from "@zcode/shared";
import { atomicWriteText } from "../src/fs/atomicFileUtils.js";
import {
  copyDataDirectory,
  getZCodeDataRootDir,
  migrateLegacyZCodeDataRoot,
  setDataBaseDir,
  verifyDataDirectoryMigrationOnStartup,
} from "../src/paths.js";
import {
  createSettingServiceWithMigrations,
  verifyConfiguredDataDirectoryMigrationOnStartup,
} from "../src/setting/settingService.js";

function createTasksDb(path: string, taskId: string) {
  const db = new DatabaseSync(path);
  try {
    db.exec(
      "CREATE TABLE tasks (task_id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL DEFAULT 0);",
    );
    db.prepare("INSERT INTO tasks(task_id, title, updated_at) VALUES (?, ?, 1)").run(
      taskId,
      taskId,
    );
  } finally {
    db.close();
  }
}

function taskIds(path: string): string[] {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return (
      db.prepare("SELECT task_id FROM tasks ORDER BY task_id").all() as { task_id: string }[]
    ).map((row) => row.task_id);
  } finally {
    db.close();
  }
}

async function makeHome(prefix: string) {
  const root = await mkdtemp(join(tmpdir(), prefix));
  const home = join(root, "home");
  const target = join(root, "target");
  const configDir = join(home, ".yazcode", "v2");
  await mkdir(configDir, { recursive: true });
  await writeFile(join(configDir, "setting.json"), JSON.stringify({}));
  process.env.ZCODE_DESKTOP_HOME_DIR = home;
  setDataBaseDir(home);
  return { root, home, target, configDir };
}

function resetHome() {
  delete process.env.ZCODE_DESKTOP_HOME_DIR;
  setDataBaseDir(null);
}

test("migrates .yazcode data to a new base, snapshots SQLite and commits the bootstrap pointer", async () => {
  const { root, home, target, configDir } = await makeHome("yazcode-data-dir-");
  try {
    await writeFile(join(configDir, "state.json"), '{"ok":true}');
    await mkdir(join(configDir, "skills", "demo"), { recursive: true });
    await writeFile(join(configDir, "skills", "demo", "SKILL.md"), "skill");
    createTasksDb(join(configDir, "tasks-index.sqlite"), "task-source");
    await writeFile(`${join(configDir, "tasks-index.sqlite")}-wal`, Buffer.alloc(0)).catch(
      () => undefined,
    );

    const { migrateDesktopDataBaseDir } = createSettingServiceWithMigrations();
    await migrateDesktopDataBaseDir(target);

    const targetConfig = join(target, ".yazcode", "v2");
    assert.equal(await readFile(join(targetConfig, "state.json"), "utf8"), '{"ok":true}');
    assert.equal(await readFile(join(targetConfig, "skills", "demo", "SKILL.md"), "utf8"), "skill");
    assert.deepEqual(taskIds(join(targetConfig, "tasks-index.sqlite")), ["task-source"]);
    assert.equal(existsSync(join(targetConfig, "tasks-index.sqlite-wal")), false);
    assert.equal(existsSync(join(targetConfig, "tasks-index.sqlite-shm")), false);
    assert.equal(existsSync(join(targetConfig, ".data-directory-migration.jsonl")), false);

    const persisted = JSON.parse(await readFile(join(configDir, "setting.json"), "utf8"));
    assert.equal(persisted.dataBaseDir, target);
    assert.match(persisted.dataDirectorySelectionId, /^[0-9a-f-]{36}$/);
    assert.equal(JSON.stringify(persisted).includes("tasks-index"), false);

    let checked = 0;
    await verifyDataDirectoryMigrationOnStartup(target, join(configDir, "setting.json"), () => {
      checked += 1;
    });
    assert.equal(checked, 0);
    await verifyConfiguredDataDirectoryMigrationOnStartup();
    // 源数据保持原样。
    assert.equal(await readFile(join(home, ".yazcode", "v2", "state.json"), "utf8"), '{"ok":true}');
  } finally {
    resetHome();
    await rm(root, { recursive: true, force: true });
  }
});

test("preserves existing valid target database and target files without merging", async () => {
  const { root, target, configDir } = await makeHome("yazcode-data-dir-existing-");
  try {
    await writeFile(join(configDir, "same.txt"), "source");
    createTasksDb(join(configDir, "tasks-index.sqlite"), "task-source");
    const targetConfig = join(target, ".yazcode", "v2");
    await mkdir(targetConfig, { recursive: true });
    await writeFile(join(targetConfig, "same.txt"), "target");
    createTasksDb(join(targetConfig, "tasks-index.sqlite"), "task-target");

    const { migrateDesktopDataBaseDir } = createSettingServiceWithMigrations();
    await migrateDesktopDataBaseDir(target);

    assert.equal(await readFile(join(targetConfig, "same.txt"), "utf8"), "target");
    assert.deepEqual(taskIds(join(targetConfig, "tasks-index.sqlite")), ["task-target"]);
    assert.deepEqual(taskIds(join(configDir, "tasks-index.sqlite")), ["task-source"]);
  } finally {
    resetHome();
    await rm(root, { recursive: true, force: true });
  }
});

test("refuses corrupt target until confirmed, then moves the corrupt group to a recovery folder", async () => {
  const { root, target, configDir } = await makeHome("yazcode-data-dir-corrupt-");
  try {
    createTasksDb(join(configDir, "tasks-index.sqlite"), "task-source");
    const targetConfig = join(target, ".yazcode", "v2");
    await mkdir(targetConfig, { recursive: true });
    const corruptBytes = Buffer.from("this is not a sqlite database");
    await writeFile(join(targetConfig, "tasks-index.sqlite"), corruptBytes);
    const { migrateDesktopDataBaseDir } = createSettingServiceWithMigrations();

    await assert.rejects(
      migrateDesktopDataBaseDir(target, async () => false),
      (error: unknown) =>
        (error as { code?: string }).code === DATA_BASE_DIR_MIGRATION_CORRUPT_ERROR_CODE,
    );
    assert.deepEqual(await readFile(join(targetConfig, "tasks-index.sqlite")), corruptBytes);
    const beforeSetting = JSON.parse(await readFile(join(configDir, "setting.json"), "utf8"));
    assert.notEqual(beforeSetting.dataBaseDir, target);

    await migrateDesktopDataBaseDir(target, async () => true);
    assert.deepEqual(taskIds(join(targetConfig, "tasks-index.sqlite")), ["task-source"]);
    const entries = await readdir(targetConfig);
    const recoveryDir = entries.find((name) =>
      name.startsWith(".data-directory-migration.jsonl.recovery-"),
    );
    assert.ok(recoveryDir, `expected recovery directory, got ${entries.join(", ")}`);
    assert.deepEqual(
      await readFile(join(targetConfig, recoveryDir, "tasks-index.sqlite")),
      corruptBytes,
    );
    const persisted = JSON.parse(await readFile(join(configDir, "setting.json"), "utf8"));
    assert.equal(persisted.dataBaseDir, target);
  } finally {
    resetHome();
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects source symlinks and leaves the pointer and target untouched", async (t) => {
  if (process.platform === "win32") {
    t.skip("Windows symlink creation may require elevation");
    return;
  }
  const { root, target, configDir } = await makeHome("yazcode-data-dir-symlink-");
  try {
    const outside = join(root, "outside.txt");
    await writeFile(outside, "outside");
    await symlink(outside, join(configDir, "linked.txt"));
    const { migrateDesktopDataBaseDir } = createSettingServiceWithMigrations();
    await assert.rejects(
      migrateDesktopDataBaseDir(target),
      (error: unknown) =>
        (error as { code?: string }).code === DATA_BASE_DIR_MIGRATION_SYMLINK_ERROR_CODE,
    );
    const setting = JSON.parse(await readFile(join(configDir, "setting.json"), "utf8"));
    assert.notEqual(setting.dataBaseDir, target);
    assert.equal(existsSync(join(target, ".yazcode", "v2")), false);
  } finally {
    resetHome();
    await rm(root, { recursive: true, force: true });
  }
});

test("a committed migration receipt left by an interrupted commit is verified and cleared on startup", async () => {
  const { root, home, target, configDir } = await makeHome("yazcode-data-dir-receipt-");
  try {
    const oldBase = home;
    const newBase = target;
    const bootstrap = join(configDir, "setting.json");
    await writeFile(join(configDir, "state.json"), "state");
    createTasksDb(join(configDir, "tasks-index.sqlite"), "task-receipt");

    await assert.rejects(
      copyDataDirectory(oldBase, newBase, {
        bootstrapSettingsFile: bootstrap,
        prepareCommit: async () => undefined,
        commit: async (selectionId, runRename) => {
          await atomicWriteText(
            bootstrap,
            JSON.stringify({ dataBaseDir: newBase, dataDirectorySelectionId: selectionId }),
            { useFileLock: false, runRename },
          );
          // 模拟提交成功但进程在清理 receipt 前中断。
          throw new Error("simulated crash after commit");
        },
      }),
      /simulated crash after commit/,
    );
    const targetConfig = join(newBase, ".yazcode", "v2");
    assert.equal(existsSync(join(targetConfig, ".data-directory-migration.jsonl")), true);

    let checked = 0;
    await verifyDataDirectoryMigrationOnStartup(newBase, bootstrap, () => {
      checked += 1;
    });
    assert.equal(checked, 1);
    assert.equal(existsSync(join(targetConfig, ".data-directory-migration.jsonl")), false);
    assert.deepEqual(taskIds(join(targetConfig, "tasks-index.sqlite")), ["task-receipt"]);

    // 再次启动无需检查。
    let checkedAgain = 0;
    await verifyDataDirectoryMigrationOnStartup(newBase, bootstrap, () => {
      checkedAgain += 1;
    });
    assert.equal(checkedAgain, 0);
  } finally {
    resetHome();
    await rm(root, { recursive: true, force: true });
  }
});

test("legacy .zcode -> .yazcode root copy excludes data directory migration receipts and recovery folders", async () => {
  const base = await mkdtemp(join(tmpdir(), "yazcode-legacy-root-"));
  try {
    const legacy = join(base, ".zcode", "v2");
    await mkdir(legacy, { recursive: true });
    await mkdir(join(legacy, ".data-directory-migration.jsonl.recovery-id"), { recursive: true });
    await writeFile(join(legacy, "keep.txt"), "keep");
    await writeFile(join(legacy, ".data-directory-migration.jsonl"), "{}\n");
    await writeFile(join(legacy, ".data-directory-migration.jsonl.abc.record"), "{}\n");
    await writeFile(
      join(legacy, ".data-directory-migration.jsonl.recovery-id", "tasks-index.sqlite"),
      "corrupt",
    );
    setDataBaseDir(base);
    migrateLegacyZCodeDataRoot();
    const nextConfig = join(getZCodeDataRootDir(), "v2");
    assert.equal(await readFile(join(nextConfig, "keep.txt"), "utf8"), "keep");
    assert.equal(existsSync(join(nextConfig, ".data-directory-migration.jsonl")), false);
    assert.equal(existsSync(join(nextConfig, ".data-directory-migration.jsonl.abc.record")), false);
    assert.equal(
      existsSync(join(nextConfig, ".data-directory-migration.jsonl.recovery-id")),
      false,
    );
  } finally {
    setDataBaseDir(null);
    await rm(base, { recursive: true, force: true });
  }
});
