/**
 * macOS Computer Use 嵌入宿主：由持有 TCC 授权的 Electron main 启动 cua-driver daemon，
 * 把 socket 路径经 ZCODE_CUA_DRIVER_SOCKET 注入 node_repl host。
 * 非 macOS 或缺少二进制/SDK 时 fail-closed，返回 undefined，不影响其它平台。
 */
import { app } from "electron";
import { createEmbeddedCuaDriverHost, type CuaDriverHost } from "@zcode/zcode-cua/driver-host";

let host: CuaDriverHost | undefined;
let socketPath: string | undefined;
let startPromise: Promise<void> | undefined;

export function getDesktopCuaDriverSocketPath(): string | undefined {
  return socketPath;
}

export function startDesktopCuaDriverHost(): Promise<void> {
  if (process.platform !== "darwin") return Promise.resolve();
  startPromise ??= (async () => {
    try {
      host = await createEmbeddedCuaDriverHost({
        isPackaged: app.isPackaged,
        resourcesPath: process.resourcesPath,
      });
      if (!host) return;
      socketPath = (await host.start()).socketPath;
    } catch (error) {
      console.warn("[cua] embedded driver host failed to start", error);
      host = undefined;
      socketPath = undefined;
    }
  })();
  return startPromise;
}

export async function stopDesktopCuaDriverHost(): Promise<void> {
  const current = host;
  host = undefined;
  socketPath = undefined;
  startPromise = undefined;
  if (!current) return;
  try {
    await current.stop();
  } catch (error) {
    console.warn("[cua] embedded driver host failed to stop", error);
  } finally {
    current.dispose();
  }
}
