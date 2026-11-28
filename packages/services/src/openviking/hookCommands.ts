import * as fs from "node:fs";
import * as path from "node:path";

import { INTEGRATION_ID } from "./mcpProxy.js";

/** 官方模板中 yazcode 接管渲染的 hook 事件（与 host 侧启用集一致）。 */
export const HOOK_EVENTS = ["SessionStart", "UserPromptSubmit", "PreToolUse", "Stop"] as const;

/** 引号感知切分：路径可能含空格，不能按空白硬拆。 */
function tokenizeCommand(command: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (const char of command) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) tokens.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current) tokens.push(current);
  return tokens;
}

/**
 * 把官方 POSIX 内联赋值的 hook 命令改写为 Windows 可执行形式：
 *   VAR1='v1' node script.mjs arg   →   set "VAR1=v1" && node script.mjs arg
 * 只有 set 链用 &&；可执行文件与其参数同属一条命令，必须用空格分隔。
 */
export function rewriteHookCommandForWindows(command: string): string {
  const withoutComment = command.replace(/\s+#\s*openviking-memory\s*$/u, "").trim();
  const vars: string[][] = [];
  let rest = withoutComment;
  for (;;) {
    const match = /^([A-Z_][A-Z0-9_]*)='([^']*)'\s+/u.exec(rest);
    if (!match) break;
    vars.push([match[1] ?? "", match[2] ?? ""]);
    rest = rest.slice(match[0].length);
  }
  const parts = tokenizeCommand(rest).map((part) => (/\s/.test(part) ? `"${part}"` : part));
  const setChain = vars.map(([name, value]) => `set "${name}=${value}"`).join(" && ");
  return setChain ? `${setChain} && ${parts.join(" ")}` : parts.join(" ");
}

/**
 * 官方 host 模板渲染。`__OPENVIKING_PLUGIN_ROOT__` 指 zcode host 目录本身
 * （<runtime>/zcode），官方 installer 就这么传；命令前缀由官方 write 阶段追加，这里
 * 按同语义补 POSIX 前缀后按平台渲染：win32 → cmd set 链
 * （rewriteHookCommandForWindows），其余平台保留 POSIX 原式——26.5.12 前无平台分支，
 * POSIX 平台生成 set 语法无法执行、hooks 静默失效（#53）。platform 仅供测试注入。
 */
export function renderHooks(
  hostRoot: string,
  integrationVersion: string,
  platform: NodeJS.Platform = process.platform,
): Record<string, unknown> {
  const templatePath = path.join(hostRoot, "hosts", "zcode", "hooks.json");
  const template = JSON.parse(fs.readFileSync(templatePath, "utf8")) as {
    hooks: Record<string, Array<{ matcher?: string; hooks: Array<Record<string, unknown>> }>>;
  };
  const envPrefix = [
    ["OPENVIKING_INTEGRATION_ID", INTEGRATION_ID],
    ["OPENVIKING_INTEGRATION_VERSION", integrationVersion],
    ["OPENVIKING_HOOK_SOURCE", "zcode"],
  ]
    .map(([name, value]) => `${name}='${value}'`)
    .join(" ");
  const rendered: Record<string, unknown> = {};
  for (const [event, groups] of Object.entries(template.hooks)) {
    if (!(HOOK_EVENTS as readonly string[]).includes(event)) continue;
    rendered[event] = groups.map((group) => ({
      ...(group.matcher === undefined ? {} : { matcher: group.matcher }),
      hooks: (group.hooks ?? []).map((hook) => {
        const command = String(hook.command ?? "")
          .replaceAll("__OPENVIKING_PLUGIN_ROOT__", hostRoot.replace(/\\/gu, "/"))
          .replaceAll("__OPENVIKING_CLIENT_ID__", "zcode")
          .trim();
        return {
          type: "command",
          // win32 是唯一生产 cmd 环境；其余平台输出 POSIX 原式（envPrefix + 命令原文）。
          command:
            platform === "win32"
              ? rewriteHookCommandForWindows(`${envPrefix} ${command}`)
              : `${envPrefix} ${command}`,
          timeout: hook.timeout,
        };
      }),
    }));
  }
  return rendered;
}
