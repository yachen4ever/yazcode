#!/usr/bin/env node
// i18n 完备性门禁（#88）：
// 1. zh-CN 必须覆盖 en-US 的全部键（en-US 是基准表，缺失键会在界面上直接露出 key 字面量）；
// 2. 代码里以字面量引用的消息 key 必须同时存在于 en-US 与 zh-CN；
// 3. 动态拼接的 key 前缀（以 "." 结尾）不做静态校验，由调用方保证。
// 允许通过 ALLOWLIST 登记确有必要的例外，登记项必须写原因。
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOCALES_DIR = join(REPO_ROOT, "packages/ui/src/i18n/locales");
const SCAN_ROOT = join(REPO_ROOT, "packages/ui/src");
const SETTINGS_SEARCH_INDEX = join(
  REPO_ROOT,
  "packages/ui/src/settings-search/settingsSearchIndex.ts",
);

const LOCALE_KEYS = ["en-US", "zh-CN"];

// 明确允许的例外：key -> 原因。没有充分理由不要在这里加条目。
const MISSING_IN_ZH_ALLOWLIST = new Map();
const UNRESOLVED_USED_KEY_ALLOWLIST = new Map();

// 消息 key 的引用形态：formatMessage({ id })、titleId/descriptionId 等字段、JSX searchId。
const USED_KEY_PATTERNS = [
  /formatMessage\(\s*\{\s*id:\s*"([^"]+)"/gs,
  /\b(?:titleId|contentTitleId|labelId|descriptionId|placeholderId|ariaLabelId|searchId)\s*:\s*"([^"]+)"/g,
  /\b(?:titleId|contentTitleId|labelId|descriptionId|placeholderId|ariaLabelId|searchId)\s*=\s*"([^"]+)"/g,
];

export function extractLocaleKeys(source) {
  // locale 表是扁平的 `"key": value,` 对象字面量；值可能跨行，但 key 总在行首缩进两格。
  const keys = new Set();
  const pattern = /^\s{2}"([^"]+)"\s*:/gm;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    keys.add(match[1]);
  }
  return keys;
}

export function extractObjectKeysByExport(source, exportName) {
  // 提取 `export const X = { ... }` 里的字面量 key 集合（request-security 等共享消息表）。
  const start = source.indexOf(`export const ${exportName} = {`);
  if (start === -1) return new Set();
  const end = source.indexOf("\n};", start);
  if (end === -1) return new Set();
  return extractLocaleKeys(source.slice(start, end));
}

export function extractSpreadNames(source) {
  const names = new Set();
  const pattern = /\.\.\.([A-Za-z_$][\w$]*)/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    names.add(match[1]);
  }
  return names;
}

export function extractUsedKeys(source, filePath = "") {
  const keys = new Set();
  const patterns =
    filePath === SETTINGS_SEARCH_INDEX
      ? [...USED_KEY_PATTERNS, /\b(?:id|description)\s*:\s*"([^"]+)"/g]
      : USED_KEY_PATTERNS;
  for (const pattern of patterns) {
    let match;
    // 每个 pattern 都是全局正则，复用时重置 lastIndex。
    pattern.lastIndex = 0;
    while ((match = pattern.exec(source)) !== null) {
      const key = match[1];
      // 动态前缀（如 "chat.capsule." + status）不是完整 key，交给运行时拼接校验。
      if (key.endsWith(".")) continue;
      keys.add(key);
    }
  }
  return keys;
}

export function compareLocaleKeys({ enKeys, zhKeys, usedKeys }) {
  const missingInZh = [...enKeys]
    .filter((key) => !zhKeys.has(key))
    .filter((key) => !MISSING_IN_ZH_ALLOWLIST.has(key))
    .sort();
  const usedMissingEn = [...usedKeys]
    .filter((key) => !enKeys.has(key))
    .filter((key) => !UNRESOLVED_USED_KEY_ALLOWLIST.has(key))
    .sort();
  const usedMissingZh = [...usedKeys]
    .filter((key) => !zhKeys.has(key))
    .filter((key) => !UNRESOLVED_USED_KEY_ALLOWLIST.has(key))
    .sort();
  return { missingInZh, usedMissingEn, usedMissingZh };
}

async function listSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "locales" || entry.name === "dist" || entry.name === "node_modules") {
        continue;
      }
      files.push(...(await listSourceFiles(path)));
    } else if (/\.(?:ts|tsx)$/u.test(entry.name)) {
      files.push(path);
    }
  }
  return files;
}

async function main() {
  // locale 表会展开 request-security 等共享消息表；补上这些 spread 的键后再比较。
  const messagesSource = await readFile(
    join(REPO_ROOT, "packages/ui/src/request-security-edition/messages.ts"),
    "utf8",
  );
  const sharedKeySets = new Map(
    ["requestSecurityMessagesEnUS", "requestSecurityMessagesZhCN"].map((name) => [
      name,
      extractObjectKeysByExport(messagesSource, name),
    ]),
  );

  const localeKeySets = new Map();
  for (const locale of LOCALE_KEYS) {
    const source = await readFile(join(LOCALES_DIR, `${locale}.ts`), "utf8");
    const keys = extractLocaleKeys(source);
    for (const name of extractSpreadNames(source)) {
      for (const key of sharedKeySets.get(name) ?? []) {
        keys.add(key);
      }
    }
    localeKeySets.set(locale, keys);
  }

  const usedKeys = new Set();
  for (const file of await listSourceFiles(SCAN_ROOT)) {
    const source = await readFile(file, "utf8");
    for (const key of extractUsedKeys(source, file)) {
      usedKeys.add(key);
    }
  }

  const enKeys = localeKeySets.get("en-US");
  const zhKeys = localeKeySets.get("zh-CN");
  const { missingInZh, usedMissingEn, usedMissingZh } = compareLocaleKeys({
    enKeys,
    zhKeys,
    usedKeys,
  });

  const failures = [];
  if (missingInZh.length > 0) {
    failures.push(
      `zh-CN 缺少 ${missingInZh.length} 个 en-US 键：\n${missingInZh.map((key) => `  - ${key}`).join("\n")}`,
    );
  }
  if (usedMissingEn.length > 0) {
    failures.push(
      `代码使用了 ${usedMissingEn.length} 个未在 en-US 定义的键：\n${usedMissingEn
        .map((key) => `  - ${key}`)
        .join("\n")}`,
    );
  }
  if (usedMissingZh.length > 0) {
    failures.push(
      `代码使用了 ${usedMissingZh.length} 个未在 zh-CN 定义的键：\n${usedMissingZh
        .map((key) => `  - ${key}`)
        .join("\n")}`,
    );
  }

  if (failures.length > 0) {
    console.error("[i18n] locale 完备性校验失败：");
    console.error(failures.join("\n\n"));
    console.error(
      "\n修复方式：补齐 locale 文案；确属例外的 key 请登记到 scripts/check-i18n-locales.mjs 的 allowlist 并写明原因。",
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `[i18n] 通过：en-US ${enKeys.size} 键，zh-CN ${zhKeys.size} 键，代码字面量引用 ${usedKeys.size} 键。`,
  );
  const extraInZh = [...zhKeys].filter((key) => !enKeys.has(key)).sort();
  if (extraInZh.length > 0) {
    console.log(
      `[i18n] 提示：zh-CN 有 ${extraInZh.length} 个 en-US 未定义的键（不阻断）：${extraInZh.join(", ")}`,
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
