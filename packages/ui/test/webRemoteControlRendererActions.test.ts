import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  executeWebRemoteControlRendererAction,
  type WebRemoteControlRendererActionPorts,
} from "@/project-sidebar/useWebRemoteControlRendererActions.js";

// 上游 v4 遗留的 vitest 风格用例；本仓的 app 单测入口是 node:test（packages/ui 的
// `test` 脚本与 scripts/run-package-node-tests.mjs 都按 node:test 选择文件），这里
// 转写成 node:test 以便随包级测试一起执行（26.6.0 重基线收尾，2026-12-14）。
interface Mock<Args extends unknown[] = unknown[], Result = unknown> {
  (...args: Args): Promise<Result>;
  calls: Args[];
  mockRejectedValueOnce(error: unknown): void;
}

function mock<Args extends unknown[] = unknown[], Result = unknown>(
  impl?: (...args: Args) => Result | Promise<Result>,
): Mock<Args, Result> {
  let rejectNext: unknown = null;
  const calls: Args[] = [];
  const fn = (async (...args: Args) => {
    calls.push(args);
    if (rejectNext) {
      const error = rejectNext;
      rejectNext = null;
      throw error;
    }
    return impl ? await impl(...args) : undefined;
  }) as Mock<Args, Result>;
  fn.calls = calls;
  fn.mockRejectedValueOnce = (error: unknown) => {
    rejectNext = error;
  };
  return fn;
}

function createPorts(projects: unknown[] = []) {
  const mutateTask = mock(async (_input: unknown) => null);
  const createScratchWorkspace = mock(async ({ name }: { name: string }) => ({
    path: `/Users/u/ZCodeProject/${name}`,
  }));
  const saveProject = mock(async (_input: unknown) => ({ id: "project-new", hostId: "local" }));
  const removeTaskState = mock();
  const ports = {
    services: {
      zcodeTaskService: {},
      windowControllerService: { mutateTask },
      fileService: { createScratchWorkspace },
      projectService: { readProjects: mock(async () => projects), saveProject },
    },
    resolveRemoteSessionId: () => "remote-session-1",
    removeTaskState,
  } as unknown as WebRemoteControlRendererActionPorts;
  return { ports, mutateTask, createScratchWorkspace, saveProject, removeTaskState };
}

describe("executeWebRemoteControlRendererAction", () => {
  it("置顶走 controller.mutateTask，带远程会话 id", async () => {
    const { ports, mutateTask, removeTaskState } = createPorts();
    const result = await executeWebRemoteControlRendererAction(
      {
        requestId: "r1",
        kind: "task-pin",
        taskId: "t1",
        workspacePath: "/w",
        workspaceIdentity: "remote:ssh:h:/w",
        pinned: true,
      },
      ports,
    );
    assert.deepEqual(result, { requestId: "r1", success: true });
    assert.equal(mutateTask.calls.length, 1);
    const [[call]] = mutateTask.calls as [
      [{ address: Record<string, unknown>; mutation: unknown }],
    ];
    assert.deepEqual(call.mutation, { kind: "pin", pinned: true });
    assert.equal(call.address.taskId, "t1");
    assert.equal(call.address.workspacePath, "/w");
    assert.equal(call.address.workspaceIdentity, "remote:ssh:h:/w");
    assert.equal(call.address.remoteSessionId, "remote-session-1");
    assert.equal(removeTaskState.calls.length, 0);
  });

  it("归档后清理本窗口会话状态", async () => {
    const { ports, mutateTask, removeTaskState } = createPorts();
    await executeWebRemoteControlRendererAction(
      { requestId: "r2", kind: "task-archive", taskId: "t1", workspacePath: "/w", archived: true },
      ports,
    );
    assert.equal(mutateTask.calls.length, 1);
    const [[call]] = mutateTask.calls as [[{ mutation: Record<string, unknown> }]];
    assert.equal(call.mutation.kind, "archive");
    assert.equal(call.mutation.archived, true);
    assert.deepEqual(removeTaskState.calls, [["/w", "t1", undefined]]);
  });

  it("归档失败时不清理会话状态", async () => {
    const { ports, mutateTask, removeTaskState } = createPorts();
    mutateTask.mockRejectedValueOnce(new Error("boom"));
    await assert.rejects(
      executeWebRemoteControlRendererAction(
        {
          requestId: "r3",
          kind: "task-archive",
          taskId: "t1",
          workspacePath: "/w",
          archived: true,
        },
        ports,
      ),
      /boom/,
    );
    assert.equal(removeTaskState.calls.length, 0);
  });

  it("取消归档不清理会话状态", async () => {
    const { ports, mutateTask, removeTaskState } = createPorts();
    await executeWebRemoteControlRendererAction(
      { requestId: "r6", kind: "task-archive", taskId: "t1", workspacePath: "/w", archived: false },
      ports,
    );
    assert.equal(mutateTask.calls.length, 1);
    const [[call]] = mutateTask.calls as [[{ mutation: Record<string, unknown> }]];
    assert.equal(call.mutation.kind, "archive");
    assert.equal(call.mutation.archived, false);
    assert.equal(removeTaskState.calls.length, 0);
  });

  it("新建项目：目录在 ~/ZCodeProject 下，并登记为项目", async () => {
    const { ports, createScratchWorkspace, saveProject } = createPorts();
    const result = await executeWebRemoteControlRendererAction(
      { requestId: "r4", kind: "workspace-create", name: "demo" },
      ports,
    );
    assert.deepEqual(result, {
      requestId: "r4",
      success: true,
      workspacePath: "/Users/u/ZCodeProject/demo",
      projectId: "project-new",
      hostId: "local",
    });
    assert.deepEqual(createScratchWorkspace.calls, [[{ name: "demo" }]]);
    assert.deepEqual(saveProject.calls, [
      [
        {
          name: "demo",
          defaultName: "demo",
          roots: ["/Users/u/ZCodeProject/demo"],
          primaryRoot: "/Users/u/ZCodeProject/demo",
        },
      ],
    ]);
  });

  it("同名项目已登记时复用，不重复创建", async () => {
    const { ports, saveProject } = createPorts([
      {
        id: "deleted",
        hostId: "local",
        deleted: true,
        roots: [{ rootPath: "/Users/u/ZCodeProject/demo" }],
      },
      { id: "existing", hostId: "local", roots: [{ rootPath: "/Users/u/ZCodeProject/demo" }] },
    ]);
    const result = await executeWebRemoteControlRendererAction(
      { requestId: "r5", kind: "workspace-create", name: "demo" },
      ports,
    );
    assert.equal((result as { success?: unknown }).success, true);
    assert.equal((result as { projectId?: unknown }).projectId, "existing");
    assert.equal(saveProject.calls.length, 0);
  });
});
