// desktop 发版矩阵合同（上游 ZCodium #108 同款模式精简版）：
// macos-14 于 2026-11-02 退役（actions/runner-images#13518）后这类 runner 退役是
// 静默发版阻断（CI 直接红且难排查），这里把 runner↔目标架构的映射锁成显式合同，
// runner 未来再退役时由本测试先行失败暴露。上轮调研依据 docs/upstream-port-tasks-20261105.md。
//
// 2026-12-14 起矩阵由 release 作业的 validate 步骤动态生成（默认只 Windows；
// legacy_platforms=true 加入 macOS/Linux 全矩阵；linux_amd64=true 仅额外加入 Linux x64）：
// GitHub Actions 的 job 级 `if` 不能引用 matrix 上下文，无法按矩阵项过滤，故用
// fromJSON(needs.release.outputs...)。本测试直接执行 workflow 里的矩阵生成片段，
// 锁住 runner 映射与默认平台口径。
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { parse } from "yaml";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const workflowText = await readFile(join(repoRoot, ".github/workflows/release.yml"), "utf8");
const workflow = parse(workflowText);

function matrixGenerationScript() {
  const validate = workflow.jobs.release.steps.find((step) => step.id === "validate");
  assert.ok(validate?.run, "release 作业必须有 validate 步骤");
  const start = validate.run.indexOf("WIN_ENTRY=");
  const marker = 'echo "desktop_matrix=$DESKTOP_MATRIX" >> "$GITHUB_OUTPUT"';
  const end = validate.run.indexOf(marker);
  assert.ok(start >= 0 && end > start, "validate 步骤必须包含 desktop_matrix 生成片段");
  return validate.run.slice(start, end + marker.length);
}

async function computeDesktopMatrix(legacyPlatforms, linuxAmd64 = false) {
  const dir = await mkdtemp(join(tmpdir(), "zcode-matrix-test-"));
  const githubOutput = join(dir, "github-output");
  await writeFile(githubOutput, "");
  try {
    await new Promise((resolveRun, rejectRun) => {
      execFile(
        "bash",
        ["-euo", "pipefail", "-c", matrixGenerationScript()],
        {
          env: {
            ...process.env,
            GITHUB_OUTPUT: githubOutput,
            LEGACY_PLATFORMS: legacyPlatforms ? "true" : "false",
            LINUX_AMD64: linuxAmd64 ? "true" : "false",
          },
        },
        (error) => (error ? rejectRun(error) : resolveRun()),
      );
    });
    const output = await readFile(githubOutput, "utf8");
    const match = /^desktop_matrix=(.+)$/mu.exec(output);
    assert.ok(match, "validate 步骤必须把 desktop_matrix 写入 GITHUB_OUTPUT");
    return JSON.parse(match[1]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("默认只构建 Windows；mac 仅在 legacy_platforms=true 时加入且绑定原生 ARM64 runner", async () => {
  const defaults = await computeDesktopMatrix(false);
  assert.deepEqual(defaults.include, [
    { runner: "windows-latest", target: "win", arch: "x64", glob: "*.exe" },
  ]);

  const legacy = await computeDesktopMatrix(true);
  const macTargets = legacy.include.filter(
    (target) => target.target === "mac" || target.runner.startsWith("macos-"),
  );
  // 本仓已移除 Intel mac 构建（release.yml 注释，用户拍板），仅 arm64 一行；
  // macos-15 是 ARM64 原生——若未来引入 Intel 目标必须显式用 macos-15-intel，不得跟随同名系统版本。
  assert.deepEqual(macTargets, [
    { runner: "macos-15", target: "mac", arch: "arm64", glob: "*.dmg" },
  ]);
  assert.deepEqual(
    legacy.include.filter((target) => target.target === "linux"),
    [
      { runner: "ubuntu-latest", target: "linux", arch: "x64", glob: "*.AppImage" },
      { runner: "ubuntu-24.04-arm", target: "linux", arch: "arm64", glob: "*.AppImage" },
    ],
  );
});

test("linux_amd64=true 只加入 Linux x64，不携带 macOS 或 Linux arm64", async () => {
  const linuxAmd64 = await computeDesktopMatrix(false, true);
  assert.deepEqual(linuxAmd64.include, [
    { runner: "windows-latest", target: "win", arch: "x64", glob: "*.exe" },
    { runner: "ubuntu-latest", target: "linux", arch: "x64", glob: "*.AppImage" },
  ]);
  const input = workflow.on.workflow_dispatch.inputs.linux_amd64;
  assert.equal(input.type, "boolean");
  assert.equal(input.default, false);
  const checksums = workflow.jobs.checksums.steps.find(
    (step) => step.name === "Merge checksum fragments",
  );
  assert.match(checksums.env.LINUX_AMD64, /inputs\.linux_amd64/);
  assert.match(checksums.run, /elif \[ "\$\{LINUX_AMD64\}" = "true" \]/);
});

test("desktop job 的 runner 与 bundle 命令由动态 matrix 驱动", () => {
  const desktop = workflow.jobs.desktop;
  assert.equal(desktop["runs-on"], "${{ matrix.runner }}");
  assert.deepEqual(
    desktop.strategy.matrix,
    "${{ fromJSON(needs.release.outputs.desktop_matrix) }}",
  );
  assert.equal(
    workflow.jobs.release.outputs.desktop_matrix,
    "${{ steps.validate.outputs.desktop_matrix }}",
  );
  const bundle = desktop.steps.find((step) => /pnpm\s+bundle:desktop\b/.test(step.run ?? ""));
  assert.equal(
    bundle?.run,
    "pnpm bundle:desktop -- --os ${{ matrix.target }} --arch ${{ matrix.arch }}",
  );
});
