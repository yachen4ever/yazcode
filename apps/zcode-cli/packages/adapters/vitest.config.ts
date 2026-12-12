import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // 上游 V4 测试按“官方平台可用”编写；审计版默认关闭，测试入口统一打开。
    setupFiles: ["./tests/setup-official-services.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // 含真实 Bash/跨进程 OAuth e2e 与资源采样断言；多文件并行会抖动。
    // 真实 Bash/跨进程 OAuth e2e 对调度敏感；失败重试一次，不掩盖持续失败。
    retry: 1,
    fileParallelism: false,
    maxWorkers: 1,
  },
});
