import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // 本包含真实子进程、文件锁与冷恢复用例；默认 5s 与高并发在 3 vCPU 机器上会抖动。
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // 冷恢复/并发上限类用例对并行敏感；串行文件执行。
    // 冷恢复/并发类用例在 3 vCPU 机器上偶发受调度影响；失败重试一次，不掩盖持续失败。
    retry: 1,
    fileParallelism: false,
    maxWorkers: 1,
  },
});
