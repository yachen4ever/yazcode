import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { compareLocaleKeys, extractLocaleKeys, extractUsedKeys } from "../check-i18n-locales.mjs";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const LOCALES_DIR = join(REPO_ROOT, "packages/ui/src/i18n/locales");

test("extractLocaleKeys 提取扁平 locale 表的 key（含跨行值）", () => {
  const keys = extractLocaleKeys(
    'const messages = {\n  "a.one": "value",\n  "a.two":\n    "multi-line value",\n};\n',
  );
  assert.deepEqual([...keys].sort(), ["a.one", "a.two"]);
});

test("extractUsedKeys 识别 formatMessage/titleId/searchId 并跳过动态前缀", () => {
  const source = `
    intl.formatMessage({ id: "settings.title" })
    intl.formatMessage({
      id: "settings.description",
    })
    const config = { titleId: "section.title", searchId: "settings.search" };
    const dynamic = intl.formatMessage({ id: "chat.capsule." + status });
    const jsx = <SettingsRow searchId="settings.row" />;
  `;
  const used = extractUsedKeys(source);
  assert.deepEqual([...used].sort(), [
    "section.title",
    "settings.description",
    "settings.row",
    "settings.search",
    "settings.title",
  ]);
});

test("compareLocaleKeys 报告 zh 缺失键与代码引用未定义键", () => {
  const { missingInZh, usedMissingEn, usedMissingZh } = compareLocaleKeys({
    enKeys: new Set(["a", "b"]),
    zhKeys: new Set(["a"]),
    usedKeys: new Set(["a", "b", "c"]),
  });
  assert.deepEqual(missingInZh, ["b"]);
  assert.deepEqual(usedMissingEn, ["c"]);
  assert.deepEqual(usedMissingZh, ["b", "c"]);
});

test("当前仓库 zh-CN 完整覆盖 en-US 键", async () => {
  const enKeys = extractLocaleKeys(await readFile(join(LOCALES_DIR, "en-US.ts"), "utf8"));
  const zhKeys = extractLocaleKeys(await readFile(join(LOCALES_DIR, "zh-CN.ts"), "utf8"));
  const result = compareLocaleKeys({ enKeys, zhKeys, usedKeys: new Set() });
  assert.deepEqual(result.missingInZh, []);
});
