import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createGitCommandProvider } from "../src/git/providers/gitCommandProvider.ts";
import { createGitWorktreeRepo } from "../src/git/managed-worktree/gitWorktreeRepo.ts";
import { createManagedWorktreeServices } from "../src/managed-worktree-tasks/service.ts";
import { createWorktreeRemovalGate } from "../src/managed-worktree-tasks/removal-gate.ts";
import { createManagedWorktreeRouter } from "../src/managed-worktree-tasks/router.ts";
import type { ProjectRepositoryContract } from "../src/project-storage/repository-contract.ts";

test("inventory scans .yazcode worktrees, groups by project/tasks, measures and removes clean worktree in background", async () => {
  const root = await mkdtemp(join(tmpdir(), "wt-inventory-"));
  const projectRoot = join(root, "projects", "repo");
  const worktreeRoot = join(root, ".yazcode", "worktrees");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...args],
      {
        cwd,
        encoding: "utf8",
      },
    ).trim();
  try {
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "README.md"), "hello\n");
    git(projectRoot, "init", "-q");
    git(projectRoot, "add", ".");
    git(projectRoot, "commit", "-qm", "init");
    const created = await createGitWorktreeRepo({
      commandProvider: createGitCommandProvider(),
      dataBaseDir: () => root,
    }).create({ sourcePath: projectRoot, ref: null });
    assert.ok(created.ok, JSON.stringify(created));
    // macOS tmpdir（/var）与 realpath（/private/var）不同：比较真实路径，避免平台符号链接差异。
    assert.ok((await realpath(created.worktree.path)).startsWith(join(await realpath(worktreeRoot), "")));

    const project = {
      id: "project-1",
      hostId: "local",
      name: "Repo",
      nameOverridden: false,
      roots: [{ rootPath: projectRoot, position: 0, isPrimary: true }],
      position: 0,
      pinned: false,
      deleted: false,
      createdAt: 1,
      updatedAt: 1,
    };
    const repository = {
      readTree: () => ({ projects: [project], tasks: [] }),
      listTasksByWorktree: ({ worktreeRoot: path }: { worktreeRoot: string }) =>
        path === created.worktree.path
          ? [
              {
                taskId: "task-1",
                workspacePath: projectRoot,
                projectId: project.id,
                title: "修复登录",
                archived: false,
                createdAt: 100,
              },
            ]
          : [],
    } as unknown as ProjectRepositoryContract;
    const activities: Array<readonly { kind: string; path: string }[]> = [];
    const services = createManagedWorktreeServices({
      repository: async () => repository,
      git: createGitWorktreeRepo({
        commandProvider: createGitCommandProvider(),
        dataBaseDir: () => root,
      }),
      removalGate: createWorktreeRemovalGate(),
      runtime: {
        hasTerminalsUnder: async () => false,
        releaseSessionsUnder: async () => ({ released: [], busy: [] }),
        measureDirectory: async () => ({ bytes: 42, lastModifiedAt: 123 }),
      },
      agent: {
        supportsWorktreeCwd: async () => true,
        sendCommand: async () => ({ commandId: "c", status: "accepted" }),
        queryCommandResult: async () => "unknown",
      },
      reportActivity: (next) => activities.push(next),
    });

    const entries = await services.inventory.listWorktrees();
    assert.equal(entries.length, 1);
    assert.equal(entries[0]!.path, created.worktree.path);
    assert.equal(entries[0]!.state, "ok");
    assert.equal(entries[0]!.project?.name, "Repo");
    assert.equal(entries[0]!.tasks[0]!.title, "修复登录");
    assert.equal(entries[0]!.supportsConfirmedTaskRemoval, true);
    assert.deepEqual(await services.inventory.measureWorktree({ path: created.worktree.path }), {
      bytes: 42,
      lastModifiedAt: 123,
    });
    // 强制删除必须确认当前使用它的任务；未确认时拒绝且目录保留。
    assert.deepEqual(
      await services.inventory.removeWorktree({
        path: created.worktree.path,
        force: true,
        confirmedTaskIds: [],
      }),
      { ok: false, error: { code: "worktree-in-use", detail: "tasks" } },
    );
    assert.equal((await services.inventory.listWorktrees()).length, 1);
    // 确认丢弃任务后可删除；删除在后台执行，状态先经事件/列表可见，最终目录消失。
    const response = await services.inventory.removeWorktree({
      path: created.worktree.path,
      force: true,
      confirmedTaskIds: ["task-1"],
    });
    assert.deepEqual(response, { ok: true });
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const remaining = await services.inventory.listWorktrees();
      if (remaining.length === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.deepEqual(await services.inventory.listWorktrees(), []);
    assert.ok(activities.some((list) => list.some((item) => item.kind === "worktree-removing")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("router forwards remote worktree creation and freezes records when device offline", async () => {
  const remoteId = "source-remote";
  const remoteIdentity = `remote:server:${remoteId}:/workspace/project`;
  const remoteService = {
    startNewTask: async () => ({ ok: true as const, creationId: "remote-1" }),
    forkToWorktree: async () => ({ ok: true as const, creationId: "remote-2" }),
    retryCreation: async () => {},
    continueWithoutWorktree: async () => {},
    dismissCreation: async () => {},
    listCreations: async () => [
      {
        id: "remote-1",
        kind: "new-task" as const,
        projectId: "p1",
        workspacePath: "/workspace/project",
        workspaceIdentity: remoteIdentity,
        phase: "creating-worktree" as const,
        ref: null,
        worktreePath: null,
        output: "",
        error: null,
        promptText: "hello",
        parentSessionId: null,
        createdAt: 1,
      },
    ],
    onDidChangeCreations: () => ({ dispose() {} }),
    onDidSettleCreation: () => ({ dispose() {} }),
    listStartRefs: async () => null,
    isWorktreeAvailable: async () => true,
    supportsWorktreeCwd: async () => true,
  };
  const local = {
    ...remoteService,
    startNewTask: async () => ({ ok: true as const, creationId: "local-1" }),
    listCreations: async () => [],
  };
  let online = new Map<string, typeof remoteService>([[remoteId, remoteService]]);
  const router = createManagedWorktreeRouter({
    local,
    sources: () => online,
  });
  router.syncSources();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(
    (await router.listCreations()).map((creation) => creation.id),
    ["remote-1"],
  );
  assert.deepEqual(
    await router.startNewTask({
      workspacePath: "/workspace/project",
      workspaceIdentity: remoteIdentity,
      projectId: "p1",
      ref: null,
      envelope: {} as never,
    }),
    { ok: true, creationId: "remote-1" },
  );
  online = new Map();
  router.syncSources();
  // 离线后记录冻结，且新请求返回 source-offline。
  assert.deepEqual(
    (await router.listCreations()).map((creation) => creation.id),
    ["remote-1"],
  );
  assert.deepEqual(
    await router.startNewTask({
      workspacePath: "/workspace/project",
      workspaceIdentity: remoteIdentity,
      projectId: "p1",
      ref: null,
      envelope: {} as never,
    }),
    { ok: false, error: { code: "source-offline" } },
  );
  router.forgetSource(remoteId);
  assert.deepEqual(await router.listCreations(), []);
  router.dispose();
});
