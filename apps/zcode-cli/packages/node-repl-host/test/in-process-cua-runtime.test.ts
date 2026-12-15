import { describe, expect, it, vi } from "vitest";
import { BROKER_SOCKET_ENV, IN_PROCESS_BROKER_SOCKET } from "@zcode/zcode-cua/broker/socketPath";
import {
  ZCODE_CUA_BROKER_SOCKET_ENV_KEY,
  ZCODE_CUA_DRIVER_EMBEDDED_ENV_KEY,
  ZCODE_CUA_DRIVER_SOCKET_ENV_KEY,
  ZCODE_CUA_IN_PROCESS_BROKER_SOCKET,
} from "@zcode/shared/runtime-env";
import { captureComputerUseRuntimeFromEnvironment } from "../src/server.js";

const CONTEXT = {
  sessionId: "in-process-test",
  runtimeScope: "main" as const,
  workspaceKey: "/tmp",
};

function createFakeDriverModule() {
  const calls = {
    create: [] as unknown[],
    connect: [] as unknown[],
    tools: [] as Array<{ name: string; argsJson: string }>,
  };
  const client = {
    callTool: vi.fn(async (name: string, argsJson: string) => {
      calls.tools.push({ name, argsJson });
      return {
        text: `ok:${name}`,
        isError: false,
        structuredJson: "{}",
        rawJson: "{}",
      };
    }),
  };
  const driverModule = {
    create: (options?: unknown) => {
      calls.create.push(options);
      return client;
    },
    connect: (path?: string) => {
      calls.connect.push(path);
      return client;
    },
  };
  return { calls, driverModule, client };
}

describe("Computer Use runtime capture", () => {
  it("agrees with the CLI on the in-process sentinel and shared env keys", () => {
    expect(IN_PROCESS_BROKER_SOCKET).toBe(ZCODE_CUA_IN_PROCESS_BROKER_SOCKET);
    expect(BROKER_SOCKET_ENV).toBe(ZCODE_CUA_BROKER_SOCKET_ENV_KEY);
    expect(ZCODE_CUA_DRIVER_SOCKET_ENV_KEY).toBe("ZCODE_CUA_DRIVER_SOCKET");
    expect(ZCODE_CUA_DRIVER_EMBEDDED_ENV_KEY).toBe("ZCODE_CUA_DRIVER_EMBEDDED");
  });

  it("fails closed without a trycua driver signal (including legacy broker sockets)", async () => {
    const { driverModule } = createFakeDriverModule();
    const options = { driverModule, platform: "win32" as const };
    expect(await captureComputerUseRuntimeFromEnvironment({}, options)).toBeUndefined();
    expect(
      await captureComputerUseRuntimeFromEnvironment(
        { [BROKER_SOCKET_ENV]: "/tmp/legacy-broker.sock" },
        options,
      ),
    ).toBeUndefined();
    expect(
      await captureComputerUseRuntimeFromEnvironment(
        { [ZCODE_CUA_DRIVER_SOCKET_ENV_KEY]: "   " },
        options,
      ),
    ).toBeUndefined();
  });

  it("uses the same-process CuaDriver.create for the embedded flag", async () => {
    const { calls, driverModule } = createFakeDriverModule();
    const runtime = await captureComputerUseRuntimeFromEnvironment(
      { [ZCODE_CUA_DRIVER_EMBEDDED_ENV_KEY]: "1" },
      { driverModule, platform: "win32" },
    );
    expect(runtime).toBeDefined();
    expect(calls.create).toHaveLength(1);
    expect(calls.connect).toHaveLength(0);

    const result = await runtime!.execute({
      toolName: "list_applications",
      arguments: {},
      context: CONTEXT,
    });
    expect(result).toMatchObject({
      isError: false,
      content: [{ type: "text", text: "ok:list_applications" }],
    });
    expect(calls.tools).toEqual([{ name: "list_applications", argsJson: "{}" }]);
    await runtime!.dispose();
  });

  it("uses the same-process CuaDriver.create for the in-process broker sentinel", async () => {
    const { calls, driverModule } = createFakeDriverModule();
    const runtime = await captureComputerUseRuntimeFromEnvironment(
      { [BROKER_SOCKET_ENV]: IN_PROCESS_BROKER_SOCKET },
      { driverModule, platform: "win32" },
    );
    expect(runtime).toBeDefined();
    expect(calls.create).toHaveLength(1);
    expect(calls.connect).toHaveLength(0);
    await runtime!.dispose();
  });

  it("connects to the macOS embedded daemon when ZCODE_CUA_DRIVER_SOCKET is present", async () => {
    const { calls, driverModule } = createFakeDriverModule();
    const runtime = await captureComputerUseRuntimeFromEnvironment(
      {
        [ZCODE_CUA_DRIVER_SOCKET_ENV_KEY]: "/tmp/zcode-cua-driver.sock",
        [ZCODE_CUA_DRIVER_EMBEDDED_ENV_KEY]: "1",
      },
      { driverModule, platform: "darwin" },
    );
    expect(runtime).toBeDefined();
    expect(calls.connect).toEqual(["/tmp/zcode-cua-driver.sock"]);
    expect(calls.create).toHaveLength(0);
    await runtime!.dispose();
  });
});
