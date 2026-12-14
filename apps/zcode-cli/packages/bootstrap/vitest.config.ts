import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // 修复原因：上游 V4 测试按“官方平台可用”编写；yazcode 审计版默认关闭全部官方服务，
    // 统一在测试入口打开，避免在凭证读取/网络短路处误判（产品默认值不变）。
    setupFiles: ["./tests/setup-official-services.ts"],
    // 本包测试含真实文件锁、SQLite 与子进程；默认 5s 在 3 vCPU 机器上会被打穿。
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // 本包含真实子进程/文件锁与并发上限类断言；多文件并行会让请求计数类用例抖动。
    fileParallelism: false,
    maxWorkers: 1,
  },
});
