import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { TaskIndexRepo } from "../src/session/taskIndexRepo.js";

// #65 验收 7 回归：项目任务在 reserve 时已写入 project_id/root_path/
// execution_directories，随后第一条 CLI 事实经 applyCliFacts → writeRecord
// 触发 upsert，曾把这些列覆盖为 NULL；冷恢复于是丢掉附加目录。
test("首个 CLI 快照不覆盖创建边界预留的项目归属", async () => {
  const directory = mkdtempSync(join(tmpdir(), "task-index-project-"));
  const rootA = join(directory, "root-a");
  const rootB = join(directory, "root-b");
  mkdirSync(rootA);
  mkdirSync(rootB);
  const repo = new TaskIndexRepo(undefined, "local", join(directory, "tasks-index.sqlite"));
  try {
    await repo.ensureReady();
    const projectRepository = await repo.getProjectRepository();
    const project = projectRepository.saveProject({
      name: "多目录验收",
      roots: [rootA, rootB],
      primaryRoot: rootA,
    });
    const taskId = "sess_project_reservation";
    projectRepository.reserveCreatedTask({
      task: { workspacePath: rootA, taskId },
      projectId: project.id,
      additionalDirectories: [rootB],
    });

    await repo.applyCliFacts({
      meta: {
        taskId,
        traceId: "trace_project_reservation",
        workspacePath: rootA,
        title: "项目归属回归",
        provider: "glm",
        mode: "build",
        model: "mock/mock-model",
        status: "completed",
        thoughtLevel: "enabled",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as never,
    });

    const directories = projectRepository.resolveSessionDirectories({
      workspacePath: rootA,
      taskId,
    });
    assert.equal(directories.projectId, project.id);
    assert.equal(directories.workspacePath, rootA);
    assert.deepEqual(directories.additionalDirectories, [rootB]);

    // 未显式固化附加目录的普通任务：保留项目归属，目录按项目当前 roots 派生
    //（26.6.0 多目录行为变化），首个 CLI 快照不能把 project_id 覆盖掉。
    const derivedTaskId = "sess_project_derived";
    projectRepository.reserveCreatedTask({
      task: { workspacePath: rootA, taskId: derivedTaskId },
      projectId: project.id,
    });
    await repo.applyCliFacts({
      meta: {
        taskId: derivedTaskId,
        traceId: "trace_project_derived",
        workspacePath: rootA,
        title: "项目目录派生",
        provider: "glm",
        mode: "build",
        model: "mock/mock-model",
        status: "completed",
        thoughtLevel: "enabled",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      } as never,
    });
    const derived = projectRepository.resolveSessionDirectories({
      workspacePath: rootA,
      taskId: derivedTaskId,
    });
    assert.equal(derived.projectId, project.id);
    assert.deepEqual(derived.additionalDirectories, [rootB]);
  } finally {
    repo.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
