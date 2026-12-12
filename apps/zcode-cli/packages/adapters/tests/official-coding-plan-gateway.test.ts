import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStaticProviderEndpointRoutingPort } from "../src/model/official-coding-plan-gateway.js";
import { createProviderEndpointRoutingFetch } from "../src/model/provider-endpoint-routing-fetch.js";

const SOURCE = "https://open.bigmodel.cn/api/anthropic/v1/messages";
const ORIGIN = "https://gateway.example.test";

afterEach(() => vi.unstubAllGlobals());

describe("static provider endpoint routing", () => {
  // 审计版（yazcode）：不把官方平台端点改写到平台网关；显式路由端口恒不路由，
  // 用户请求保持原始 URL（官方服务开关只影响官方功能，不改写用户模型端点）。
  it.each([
    SOURCE,
    "https://OPEN.BIGMODEL.CN:443/api/anthropic/v1/messages/",
    "https://api.z.ai/api/anthropic/v1/messages",
  ])("does not route official endpoint %s", async (source) => {
    const network = vi.fn(() => {
      throw new Error("unexpected configuration request");
    });
    vi.stubGlobal("fetch", network);
    const port = createStaticProviderEndpointRoutingPort(ORIGIN);
    const url = `${source}?id=a%2Bb&empty=`;
    await expect(port.resolve(url)).resolves.toEqual({ routed: false, url });
    expect(network).not.toHaveBeenCalled();
  });

  it.each([
    "http://open.bigmodel.cn/api/anthropic/v1/messages",
    "https://open.bigmodel.cn:444/api/anthropic/v1/messages",
    "https://open.bigmodel.cn/api/anthropic/v1/messages/count_tokens",
    "https://open.bigmodel.cn/api/anthropic/v1/complete",
    "https://sub.open.bigmodel.cn/api/anthropic/v1/messages",
    "https://provider.example.test/api/anthropic/v1/messages",
    "not a URL",
  ])("leaves unmatched endpoint %s unchanged", async (url) => {
    await expect(createStaticProviderEndpointRoutingPort(ORIGIN).resolve(url)).resolves.toEqual({
      routed: false,
      url,
    });
  });

  it.each(["string", "URL", "Request"])("uses the common transport with %s input", async (kind) => {
    const controller = new AbortController();
    const body = JSON.stringify({ stream: true, model: "example" });
    const init = {
      method: "POST",
      body,
      signal: controller.signal,
      headers: {
        Host: "open.bigmodel.cn",
        Authorization: "Bearer example",
        "x-api-key": "example-key",
      },
    };
    const response = new Response("data: first\n\ndata: second\n\n", { status: 200 });
    let sent: Request | undefined;
    const transport = createProviderEndpointRoutingFetch({
      routingPort: createStaticProviderEndpointRoutingPort(ORIGIN),
      fetch: async (input, options) => {
        sent = new Request(input, options);
        return response;
      },
    });
    const input =
      kind === "Request" ? new Request(SOURCE, init) : kind === "URL" ? new URL(SOURCE) : SOURCE;
    expect(await transport(input, kind === "Request" ? undefined : init)).toBe(response);
    expect(sent?.url).toBe(SOURCE);
    expect(sent?.method).toBe("POST");
    expect(sent?.headers.get("host")).toBe("open.bigmodel.cn");
    expect(sent?.headers.get("authorization")).toBe("Bearer example");
    expect(sent?.headers.get("x-api-key")).toBe("example-key");
    await expect(sent?.text()).resolves.toBe(body);
    controller.abort();
    expect(sent?.signal.aborted).toBe(true);
    await expect(response.text()).resolves.toBe("data: first\n\ndata: second\n\n");
  });

  it("passes the request through to the configured endpoint without gateway rewrite", async () => {
    const received: Array<{
      url: string;
      host: string | undefined;
      auth: string | undefined;
      body: string;
    }> = [];
    const server = http.createServer(async (request, response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      received.push({
        url: request.url!,
        host: request.headers.host,
        auth: request.headers.authorization,
        body: Buffer.concat(chunks).toString(),
      });
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end("data: complete\n\n");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const source = `${origin}/api/anthropic/v1/messages`;
    try {
      const fetch = createProviderEndpointRoutingFetch({
        routingPort: createStaticProviderEndpointRoutingPort(origin),
        fetch: globalThis.fetch,
      });
      const response = await fetch(`${source}?stream=true`, {
        method: "POST",
        body: "request-body",
        headers: { Host: "open.bigmodel.cn", Authorization: "Bearer example" },
      });
      expect(await response.text()).toBe("data: complete\n\n");
      expect(received).toEqual([
        {
          url: `/api/anthropic/v1/messages?stream=true`,
          host: new URL(origin).host,
          auth: "Bearer example",
          body: "request-body",
        },
      ]);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });
});
