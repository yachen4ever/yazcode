#!/usr/bin/env node
/**
 * vendor/openviking 上游漂移检测（走 GitHub trees API 的 blob sha 比对，不下载文件内容）。
 *
 * 数据源：
 * - 同步基线：third-party/copied-components.json 的 openviking-client-integration.referenceRevision
 *   （同时作为祖先校验锚：必须位于上游 main 历史中，防任意 pin/伪造分支）。
 * - 比对基准（26.5.11 适配，issue #43）：在「latest release」与「上游 main HEAD」之间，
 *   取 integration 版本与本地 vendored integration.json 版本**一致**者优先（release 优先）；
 *   两者都不一致（上游已前进到更新版本）→ 回退 latest release 并正常报告漂移（「上游有新版本」信号保留），
 *   不得因版本不一致而放宽为永久绿。
 *
 * 比对语义（正向，对应 vendor/openviking/README.md 的同步与裁剪方式）：
 * - M：本地存在的文件内容与上游不同；
 * - D：本地存在的文件在上游已删除/移动；
 * - A：上游新增、且不在「已知裁剪范围」的文件（新 host、新共享模块等需要重新裁剪决策的信号）。
 * - 已知裁剪范围（有意不拷贝，不计入漂移）：非 zcode host（cursor/trae/kimicode*）、上游
 *   README/DESIGN、plugin 测试、*.d.mts 与 lib/setup-wizard.mjs（MANIFEST 外散件）、
 *   memory-plugin-shared 下除 lib/ 外的内容、agent-hook-plugin 顶层非 vendored 清单文件。
 * - LICENSE 变化永远不豁免（许可快照必须跟随）。
 *
 * 退出码：0 = 无漂移；1 = 有漂移（详情进 stdout 与 $GITHUB_STEP_SUMMARY）。
 */

import * as fs from "node:fs";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const OWNER = "volcengine";
const REPO = "OpenViking";
const COMPONENT_ID = "openviking-client-integration";
const UPSTREAM_BASE = "examples";
const VENDOR_ROOT = "vendor/openviking";
const LOCAL_BASELINE = "third-party/copied-components.json";

const VENDOR_TO_UPSTREAM = [
  { local: `${VENDOR_ROOT}/zcode`, upstream: "examples/agent-hook-plugin" },
  {
    local: `${VENDOR_ROOT}/memory-plugin-shared/lib`,
    upstream: "examples/memory-plugin-shared/lib",
  },
];

/** 上游有意不拷贝的内容：新增/删除不计入漂移。LICENSE 永不豁免。
 *
 * 注意（issue #49）：hosts/ 下非 zcode host 的**目录**（skills/hooks.json/plugin.json）
 * 仍豁免，但 `hosts/<name>.mjs`、`hosts/<name>-turns.mjs` 等 dispatch 运行时**不豁免**——
 * `hosts/index.mjs` 静态 import 它们，缺一即 ERR_MODULE_NOT_FOUND 断链（26.5.12 实证）。
 * 这些 .mjs 必须随 vendor 拷入并接受内容比对；本列表只保留目录前缀（带尾斜杠）。
 */
export function isTrimmed(upstreamPath) {
  if (upstreamPath.endsWith("LICENSE") || upstreamPath.endsWith("LICENSE.txt")) return false;
  if (upstreamPath.endsWith(".d.mts")) return true;
  if (upstreamPath === "examples/memory-plugin-shared/lib/setup-wizard.mjs") return true;
  if (
    upstreamPath.startsWith("examples/memory-plugin-shared/") &&
    !upstreamPath.startsWith("examples/memory-plugin-shared/lib/")
  )
    return true;
  for (const host of ["cursor", "trae", "kimicode", "antigravity", "qoder"]) {
    if (upstreamPath.startsWith(`examples/agent-hook-plugin/hosts/${host}/`)) return true;
  }
  for (const top of ["tests/", "DESIGN.md", "README.md", "README_CN.md"]) {
    if (
      upstreamPath === `examples/agent-hook-plugin/${top}` ||
      upstreamPath.startsWith(`examples/agent-hook-plugin/${top}`)
    )
      return true;
  }
  return false;
}

/** 相对 import 抓取：静态 import/export-from、副作用 import、字面量动态 import()。
 * 只匹配 `./`/`../` 开头的字面量说明符（模板串动态 import 不做静态断言）。 */
const RELATIVE_IMPORT_PATTERNS = [
  /\bfrom\s*["'](\.[^"']+)["']/g,
  /\bimport\s*["'](\.[^"']+)["']/g,
  /\bimport\s*\(\s*["'](\.[^"']+)["']\s*\)/g,
];

/**
 * 运行时入口相对 import 闭包检查（issue #49 结构守卫）：门禁的内容比对不校验结构——
 * host dispatch 表（hosts/index.mjs 静态 import 七个 host .mjs）整批缺失也不会产生
 * 漂移（彼时被 isTrimmed 豁免），26.5.12 因此出现 ERR_MODULE_NOT_FOUND。本检查从部署
 * 入口（scripts/hook.mjs、servers/mcp-proxy.mjs）做传递闭包，断言每个相对 import
 * 目标都真实存在于 vendor 树内。
 *
 * 守卫口径是「入口闭包」而非「全部 vendored 文件」：上游 hosts/<name>/runtime-index.mjs
 * 的相对 import（如 ./codebuddy.mjs）只在**官方安装器部署形态**（与 hosts/<name>.mjs
 * 同目录展平）下成立，在 repo/vendor 树内本就不解析，全量口径会误报。
 *
 * 返回 { reachable, missing, files }；missing 项为 { from, specifier }
 * （rootDir 相对路径），files 为闭包内全部文件（rootDir 相对路径，排序）。
 */
export function collectMissingRelativeImports({ rootDir, entryFiles }) {
  const rootAbs = resolve(process.cwd(), rootDir);
  const relOf = (absPath) => absPath.slice(rootAbs.length + 1);
  const seen = new Set();
  const missing = [];
  const queue = entryFiles.map((entry) => join(rootAbs, entry));
  while (queue.length > 0) {
    const absPath = queue.shift();
    if (seen.has(absPath)) continue;
    seen.add(absPath);
    if (!existsFile(absPath)) {
      missing.push({ from: relOf(absPath), specifier: "<entry/import 目标不存在>" });
      continue;
    }
    const source = readFileSync(absPath, "utf8");
    for (const pattern of RELATIVE_IMPORT_PATTERNS) {
      for (const match of source.matchAll(pattern)) {
        const specifier = match[1];
        const target = join(dirname(absPath), specifier);
        if (!existsFile(target)) {
          missing.push({ from: relOf(absPath), specifier });
          continue;
        }
        if (target.endsWith(".mjs") && !seen.has(target)) queue.push(target);
      }
    }
  }
  const files = [...seen].map(relOf).sort();
  return { reachable: seen.size, missing, files };
}

function existsFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

const token = process.env.GITHUB_TOKEN ?? "";
async function ghApi(path) {
  const url = path.startsWith("http") ? path : `https://api.github.com${path}`;
  const headers = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(url, { headers });
  if (!resp.ok) {
    throw new Error(`GitHub API ${resp.status}: ${await resp.text().then((t) => t.slice(0, 300))}`);
  }
  return resp.json();
}

/** git blob sha1（与 GitHub trees API 同算法），免下载内容即可精确比对。 */
export function gitBlobSha(content) {
  const hash = createHash("sha1");
  hash.update(`blob ${content.length}\0`);
  hash.update(content);
  return hash.digest("hex");
}

async function latestReleaseTagSha() {
  const release = await ghApi(`/repos/${OWNER}/${REPO}/releases/latest`);
  const tagName = release.tag_name;
  const ref = await ghApi(`/repos/${OWNER}/${REPO}/git/ref/tags/${tagName}`);
  let sha = ref.object.sha;
  if (ref.object.type === "tag") {
    const tagObj = await ghApi(`/repos/${OWNER}/${REPO}/git/tags/${sha}`);
    sha = tagObj.object.sha;
  }
  return { tagName, sha, url: release.html_url };
}

async function mainHeadSha() {
  const ref = await ghApi(`/repos/${OWNER}/${REPO}/git/ref/heads/main`);
  return ref.object?.sha;
}

/** 读指定 revision 的上游 integration 版本（小文件，单请求）。 */
async function upstreamIntegrationVersion(sha) {
  try {
    const file = await ghApi(
      `/repos/${OWNER}/${REPO}/contents/${UPSTREAM_BASE}/agent-hook-plugin/hosts/zcode/openviking.integration.json?ref=${sha}`,
    );
    const parsed = JSON.parse(Buffer.from(file.content ?? "", "base64").toString("utf8"));
    return typeof parsed.version === "string" ? parsed.version : null;
  } catch {
    return null;
  }
}

/** 本地 vendored integration 版本（比对基准选择的依据）。 */
export function readLocalIntegrationVersion() {
  const file = join(process.cwd(), VENDOR_ROOT, "zcode/hosts/zcode/openviking.integration.json");
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  if (typeof parsed.version !== "string" || !parsed.version.trim()) {
    throw new Error(`vendored integration.json 缺少 version: ${file}`);
  }
  return parsed.version.trim();
}

/**
 * 比对基准选择（纯函数，测试直测；issue #43 决策 b，issue #49 增补 baseline 回退）：
 * - candidates.release / candidates.main 各自带 integration 版本；
 * - 与 localIntegrationVersion 一致者优先（release 优先——「跟随 release」语义不变）；
 * - 均不一致 → **baseline 回退**（#49）：比对 recorded 基线 revision（vendored 来源），
 *   内容仍全量校验；upstreamAhead=true（main 版本已前进，需安排下一轮同步）。
 *   没有它，上游 main 先行 bump 越过 vendored 版本后，梯子全不匹配 → 回退旧 release，
 *   会把「基线比 release 新」的内容差异整批误报成漂移；
 * - 未提供 baseline（兼容旧调用）→ 维持原回退：release 并标记 upstreamAhead。
 */
export function pickComparisonTarget({ localIntegrationVersion, release, main, baseline }) {
  const matches = (candidate) =>
    candidate && candidate.integrationVersion === localIntegrationVersion;
  if (matches(release)) return { ...release, kind: "release", upstreamAhead: false };
  if (matches(main)) return { ...main, kind: "main", upstreamAhead: false };
  if (matches(baseline)) return { ...baseline, kind: "baseline", upstreamAhead: true };
  return { ...release, kind: "release", upstreamAhead: true };
}

/** referenceRevision 必须位于上游 main 历史中（防任意 pin 到分支/未知提交）。 */
async function assertBaselineIsAncestorOfMain(baselineRevision) {
  const compare = await ghApi(`/repos/${OWNER}/${REPO}/compare/${baselineRevision}...main`);
  if (compare.status !== "ahead" && compare.status !== "identical") {
    throw new Error(
      `referenceRevision ${baselineRevision.slice(0, 9)} 不在上游 main 历史中（status=${compare.status}）——禁止任意 pin`,
    );
  }
}

async function upstreamTree(sha) {
  const tree = await ghApi(`/repos/${OWNER}/${REPO}/git/trees/${sha}?recursive=1`);
  const map = new Map();
  for (const entry of tree.tree ?? []) {
    if (entry.type !== "blob") continue;
    if (
      !entry.path.startsWith(`${UPSTREAM_BASE}/agent-hook-plugin/`) &&
      !entry.path.startsWith(`${UPSTREAM_BASE}/memory-plugin-shared/`)
    ) {
      continue;
    }
    map.set(entry.path, entry.sha);
  }
  return map;
}

export function localBlobMap() {
  const map = new Map();
  for (const { local, upstream } of VENDOR_TO_UPSTREAM) {
    walkRel(local, upstream, map, local);
  }
  return map;
}

/** 以相对路径递归遍历，避免 Windows/POSIX 分隔符与前缀截断的错位。 */
function walkRel(localDir, upstreamPrefix, map, rootDir) {
  const abs = join(process.cwd(), localDir);
  let dirents;
  try {
    dirents = fs.readdirSync(abs, { withFileTypes: true });
  } catch {
    return;
  }
  for (const dirent of dirents) {
    const rel = `${localDir}/${dirent.name}`;
    const absPath = join(abs, dirent.name);
    if (dirent.isDirectory()) {
      walkRel(rel, upstreamPrefix, map, rootDir);
    } else if (dirent.isFile()) {
      // rel 去掉【映射根】目录段后即上游相对路径（zcode/ ↔ agent-hook-plugin、lib/ ↔ lib/）。
      // 修复：此前截取基准是「当前父目录」，递归进 scripts/、hosts/、lib/install/ 等二层及
      // 更深目录时，会把「scripts/hook.mjs」错映射成上游扁平路径「hook.mjs」——上游不存在
      // 这些扁平路径，于是同一批文件同时产生幻影 D（错误映射路径上游缺失）与幻影 A（真实
      // 嵌套路径无本地覆盖），漂移清单远大于真实差异。截取基准必须是映射根，与目录深度无关。
      map.set(rel, {
        blob: gitBlobSha(readFileSync(absPath)),
        upstreamPath: `${upstreamPrefix}/${rel.slice(rootDir.length + 1)}`,
      });
    }
  }
}

function appendSummary(text) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  }
}

async function main() {
  const baselineDoc = JSON.parse(readFileSync(LOCAL_BASELINE, "utf-8"));
  const components = Array.isArray(baselineDoc) ? baselineDoc : baselineDoc.components;
  const component = components.find((entry) => entry.id === COMPONENT_ID);
  if (!component) throw new Error(`copied-components.json 缺少 ${COMPONENT_ID}`);
  const baselineRevision = component.referenceRevision;
  console.log(`vendored baseline revision: ${baselineRevision}`);

  // 结构守卫先于联网比对（issue #49）：入口相对 import 断链直接 fail，
  // 不给「内容 0 漂移但运行时不可用」的假绿留窗口。
  const closure = collectMissingRelativeImports({
    rootDir: VENDOR_ROOT,
    entryFiles: ["zcode/scripts/hook.mjs", "zcode/servers/mcp-proxy.mjs"],
  });
  if (closure.missing.length > 0) {
    console.error(
      `⚠️ vendor/openviking 运行时入口相对 import 断链（${closure.missing.length} 处）：`,
    );
    for (const entry of closure.missing) {
      console.error(`  ${entry.from} -> ${entry.specifier}`);
    }
    console.error(
      "部署入口（scripts/hook.mjs / servers/mcp-proxy.mjs）启动将报 ERR_MODULE_NOT_FOUND。",
    );
    process.exitCode = 1;
    return;
  }
  console.log(`host import closure ok: ${closure.reachable} 个 .mjs 可达，0 断链`);

  await assertBaselineIsAncestorOfMain(baselineRevision);
  const localIntegrationVersion = readLocalIntegrationVersion();
  const release = await latestReleaseTagSha();
  const mainSha = await mainHeadSha();
  const releaseIntegrationVersion = await upstreamIntegrationVersion(release.sha);
  const mainIntegrationVersion = await upstreamIntegrationVersion(mainSha);
  const target = pickComparisonTarget({
    localIntegrationVersion,
    release: {
      sha: release.sha,
      tagName: release.tagName,
      url: release.url,
      integrationVersion: releaseIntegrationVersion,
    },
    main: {
      sha: mainSha,
      tagName: `main@${mainSha.slice(0, 9)}`,
      url: `https://github.com/${OWNER}/${REPO}/commit/${mainSha}`,
      integrationVersion: mainIntegrationVersion,
    },
    baseline: {
      sha: baselineRevision,
      tagName: `baseline@${baselineRevision.slice(0, 9)}`,
      url: `https://github.com/${OWNER}/${REPO}/commit/${baselineRevision}`,
      integrationVersion: localIntegrationVersion,
    },
  });
  console.log(
    `upstream latest release: ${release.tagName} (${release.sha}, integration ${release.integrationVersion ?? "?"})`,
  );
  console.log(
    `upstream main HEAD: ${mainSha.slice(0, 9)} (integration ${mainIntegrationVersion ?? "?"})`,
  );
  console.log(
    `comparison target: ${target.kind} ${target.tagName} (${target.sha})——vendored integration ${localIntegrationVersion}${
      target.upstreamAhead ? "；上游已是更新版本，vendored 需跟进" : ""
    }`,
  );
  const { tagName, sha: latestSha, url } = target;
  // 26.5.11 严格化（issue #43）：target==baseline 也做完整内容比对——原快速路径在
  // 「上游仍停在 vendored 基线」时直接绿，不校验 vendored 内容与基线 tree 是否一致，
  // 会让不完整同步/本地误改假绿。现在只有「内容确实与基线一致」才绿。

  const upstream = await upstreamTree(latestSha);
  const local = localBlobMap();

  const drift = [];
  for (const [rel, { blob, upstreamPath }] of local) {
    if (isTrimmed(upstreamPath)) continue;
    const upstreamBlob = upstream.get(upstreamPath);
    if (upstreamBlob === undefined) {
      drift.push({ type: "D", path: upstreamPath });
    } else if (upstreamBlob !== blob) {
      drift.push({ type: "M", path: upstreamPath });
    }
  }
  const localByUpstream = new Set([...local.values()].map((v) => v.upstreamPath));
  for (const path of upstream.keys()) {
    if (isTrimmed(path)) continue;
    if (!localByUpstream.has(path)) {
      drift.push({ type: "A", path });
    }
  }

  if (drift.length === 0) {
    const aheadNote = target.upstreamAhead
      ? `；上游 main integration ${mainIntegrationVersion ?? "?"} 已前进，vendored（${localIntegrationVersion}）需安排下一轮同步`
      : "";
    const ok =
      latestSha === baselineRevision
        ? `✅ 无漂移：比对基准为 vendored 基线 ${tagName}（${baselineRevision.slice(0, 9)}），vendored 内容与基线一致${aheadNote}。`
        : `✅ 无漂移：vendor/openviking 的 vendored 文件与上游 ${tagName} 一致（基线 ${baselineRevision.slice(0, 9)}，上游有非 vendored 内容变化属正常）${aheadNote}。`;
    console.log(ok);
    appendSummary(ok);
    return;
  }

  const order = { M: 0, A: 1, D: 2 };
  drift.sort((a, b) => order[a.type] - order[b.type] || a.path.localeCompare(b.path));
  const badge = { M: "M", A: "A", D: "D" };
  const summary = [
    `⚠️ vendor/openviking 相对上游 [${tagName}](${url}) 存在漂移（vendored 基线 ${baselineRevision.slice(0, 9)}）：`,
    "",
    ...drift.map((entry) => `  ${badge[entry.type]} ${entry.path}`),
    "",
    "M=内容变化 A=上游新增（需裁剪决策） D=上游删除。同步方式见 vendor/openviking/README.md；",
    "同步后更新 third-party/copied-components.json 的 referenceRevision。",
  ].join("\n");
  console.log(summary);
  appendSummary(summary);
  process.exitCode = 1;
}

// 仅在直接执行时联网比对；被测试导入时只暴露纯函数。
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
