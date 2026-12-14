#!/usr/bin/env node
/**
 * 把 mock-cdn 的 Source Server 目录式 remote 资源转换为 GitHub Release 扁平资产布局。
 *
 * mock-cdn（stage:remote-assets 产出，上游 v4 契约）：
 *   releases/<version>/source-server-release.json
 *   releases/<version>/zcode-server-<target>.tar.gz
 *
 * GitHub Release（本脚本产出，供 gh release upload 使用）：
 *   source-server-release.json                     # descriptor；urls 重写为扁平资产名
 *   zz-zcode-server-<target>.tar.gz                # 归档统一加 zz- 排序前缀
 *
 * GitHub Release 的 asset 名不允许 "/"；`zz-` 把 remote assets 沉到发布页最后，让
 * 安装包与更新元数据保持在前。descriptor 保持固定文件名（客户端按该名探测，见
 * packages/desktop/src/host/sourceServerReleaseResolver.ts），归档名写入 urls。
 */
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultSourceDir = join(repoRoot, "packages/desktop/mock-cdn");
const defaultOutDir = join(repoRoot, "dist/remote-assets-github");
const DESCRIPTOR_FILE_NAME = "source-server-release.json";
const REMOTE_ASSET_DISPLAY_PREFIX = "zz-";
const SAFE_ARCHIVE_FILE_NAME = /^[A-Za-z0-9._-]+\.tar\.gz$/u;
const SHA256_PATTERN = /^[a-f0-9]{64}$/iu;
// 与 @zcode/shared 的 sourceServerReleaseTargetSchema 对齐；发布未知 target 客户端无法消费。
const SOURCE_SERVER_RELEASE_TARGETS = new Set([
  "linux-x64",
  "linux-arm64",
  "darwin-x64",
  "darwin-arm64",
]);

export function toGithubArchiveName(fileName) {
  const value = String(fileName);
  if (!SAFE_ARCHIVE_FILE_NAME.test(value)) {
    throw new Error(`[publish-remote-assets] unsafe archive file name: ${value}`);
  }
  return `${REMOTE_ASSET_DISPLAY_PREFIX}${value}`;
}

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function assertSafeOutDir(outDir, sourceDir) {
  // 输出目录会被整体重建；拒绝会误删仓库、源目录或其祖先的路径。
  if ((repoRoot + sep).startsWith(outDir + sep)) {
    throw new Error(`[publish-remote-assets] refusing to clean output directory: ${outDir}`);
  }
  if ((sourceDir + sep).startsWith(outDir + sep)) {
    throw new Error(
      `[publish-remote-assets] output directory must not contain the mock-cdn source: ${outDir}`,
    );
  }
}

function assertArchiveShape(archive, index, expectedVersion) {
  const label = `archives[${index}]`;
  if (!archive || typeof archive !== "object" || Array.isArray(archive)) {
    throw new Error(`[publish-remote-assets] ${label} must be an object`);
  }
  if (typeof archive.target !== "string" || !archive.target.trim()) {
    throw new Error(`[publish-remote-assets] ${label}.target is required`);
  }
  if (!SOURCE_SERVER_RELEASE_TARGETS.has(archive.target)) {
    throw new Error(`[publish-remote-assets] ${label}.target is unsupported: ${archive.target}`);
  }
  if (archive.version !== expectedVersion) {
    throw new Error(
      `[publish-remote-assets] ${label}.version mismatch: expected=${expectedVersion}, ` +
        `actual=${String(archive.version)}`,
    );
  }
  if (typeof archive.fileName !== "string" || !SAFE_ARCHIVE_FILE_NAME.test(archive.fileName)) {
    throw new Error(
      `[publish-remote-assets] ${label}.fileName is unsafe: ${String(archive.fileName)}`,
    );
  }
  if (archive.fileName !== `zcode-server-${archive.target}.tar.gz`) {
    throw new Error(
      `[publish-remote-assets] ${label}.fileName must be zcode-server-${archive.target}.tar.gz`,
    );
  }
  if (typeof archive.sha256 !== "string" || !SHA256_PATTERN.test(archive.sha256)) {
    throw new Error(`[publish-remote-assets] ${label}.sha256 is invalid`);
  }
  if (!Number.isSafeInteger(archive.sizeBytes) || archive.sizeBytes <= 0) {
    throw new Error(`[publish-remote-assets] ${label}.sizeBytes must be a positive integer`);
  }
  if (!Array.isArray(archive.urls) || archive.urls.length === 0) {
    throw new Error(`[publish-remote-assets] ${label}.urls must be a non-empty array`);
  }
}

export function buildGithubAssetLayout(options = {}) {
  const sourceDir = resolve(options.sourceDir ?? defaultSourceDir);
  const outDir = resolve(options.outDir ?? defaultOutDir);
  const expectedVersion = options.expectedVersion?.trim();
  if (!expectedVersion) {
    throw new Error("[publish-remote-assets] expectedVersion is required");
  }

  const releaseDir = join(sourceDir, "releases", expectedVersion);
  if (!existsSync(releaseDir)) {
    throw new Error(
      `[publish-remote-assets] mock-cdn release directory not found: ${releaseDir}. ` +
        "Run `pnpm prepare:remote-assets` for this version first.",
    );
  }
  const descriptorPath = join(releaseDir, DESCRIPTOR_FILE_NAME);
  if (!existsSync(descriptorPath)) {
    throw new Error(
      `[publish-remote-assets] Source Server descriptor not found: ${descriptorPath}. ` +
        "Run `pnpm prepare:remote-assets` for this version first.",
    );
  }
  const descriptor = readJsonFile(descriptorPath);
  if (descriptor.schemaVersion !== 1) {
    throw new Error(
      `[publish-remote-assets] unsupported descriptor schemaVersion: ${String(descriptor.schemaVersion)}`,
    );
  }
  if (descriptor.version !== expectedVersion) {
    throw new Error(
      `[publish-remote-assets] descriptor version mismatch: expected=${expectedVersion}, ` +
        `actual=${String(descriptor.version)}`,
    );
  }
  if (!Array.isArray(descriptor.archives) || descriptor.archives.length === 0) {
    throw new Error(`[publish-remote-assets] descriptor has no archives: ${descriptorPath}`);
  }
  descriptor.archives.forEach((archive, index) =>
    assertArchiveShape(archive, index, expectedVersion),
  );

  const requestedTargets =
    options.targets && options.targets.length > 0 ? [...new Set(options.targets)] : null;
  const selected = requestedTargets
    ? descriptor.archives.filter((archive) => requestedTargets.includes(archive.target))
    : descriptor.archives;
  if (selected.length === 0) {
    throw new Error(
      `[publish-remote-assets] no archives matched targets: ${requestedTargets?.join(",") ?? "<all>"}`,
    );
  }

  assertSafeOutDir(outDir, sourceDir);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const files = [];
  const usedNames = new Set();
  const usedTargets = new Set();
  const archives = [];
  let totalBytes = 0;

  for (const archive of selected) {
    if (usedTargets.has(archive.target)) {
      throw new Error(`[publish-remote-assets] duplicate target: ${archive.target}`);
    }
    usedTargets.add(archive.target);

    const sourcePath = join(releaseDir, archive.fileName);
    if (!existsSync(sourcePath)) {
      throw new Error(
        `[publish-remote-assets] archive missing: ${sourcePath} (target=${archive.target})`,
      );
    }
    const sourceSize = statSync(sourcePath).size;
    if (sourceSize !== archive.sizeBytes) {
      throw new Error(
        `[publish-remote-assets] archive size mismatch: ${sourcePath} ` +
          `(expected=${archive.sizeBytes}, actual=${sourceSize})`,
      );
    }
    // 发布的是内容寻址制品：复制前必须复验 descriptor.sha256，避免把损坏或被替换的
    // 文件以“同名可信制品”发出去，客户端到下载时才发现 sha 不匹配。
    const actualSha256 = sha256File(sourcePath);
    if (actualSha256 !== String(archive.sha256).toLowerCase()) {
      throw new Error(
        `[publish-remote-assets] archive sha256 mismatch: ${sourcePath} ` +
          `(expected=${String(archive.sha256)}, actual=${actualSha256})`,
      );
    }

    const artifactName = toGithubArchiveName(archive.fileName);
    if (usedNames.has(artifactName)) {
      throw new Error(`[publish-remote-assets] duplicate artifact name: ${artifactName}`);
    }
    usedNames.add(artifactName);
    copyFileSync(sourcePath, join(outDir, artifactName));
    totalBytes += sourceSize;
    files.push(artifactName);
    // descriptor 的 urls 是客户端实际下载入口：必须指向扁平化后的资产名；
    // fileName 保持上游契约的 zcode-server-<target>.tar.gz，供客户端 cache 命名与身份校验。
    archives.push({ ...archive, urls: [artifactName] });
  }

  const outputDescriptor = {
    schemaVersion: descriptor.schemaVersion,
    version: expectedVersion,
    archives,
  };
  writeFileSync(
    join(outDir, DESCRIPTOR_FILE_NAME),
    `${JSON.stringify(outputDescriptor, null, 2)}\n`,
    "utf8",
  );
  files.push(DESCRIPTOR_FILE_NAME);

  return {
    sourceDir,
    outDir,
    version: expectedVersion,
    targets: archives
      .map((archive) => archive.target)
      .sort((left, right) => left.localeCompare(right, "en")),
    files,
    totalBytes,
  };
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--source") {
      args.sourceDir = argv[++index];
    } else if (token === "--out") {
      args.outDir = argv[++index];
    } else if (token === "--targets" || token === "--platforms") {
      args.targets = (argv[++index] ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    } else if (token === "--version") {
      args.expectedVersion = argv[++index];
    } else {
      throw new Error(`[publish-remote-assets] unknown argument: ${token}`);
    }
  }
  return args;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const result = buildGithubAssetLayout({
    ...args,
    // 与构建链同一优先级：显式 --version > ZCODE_APP_VERSION（CI 审计版本）> package.json。
    expectedVersion:
      args.expectedVersion?.trim() ||
      process.env.ZCODE_APP_VERSION?.trim() ||
      readJsonFile(join(repoRoot, "package.json")).version,
  });
  const megabytes = (result.totalBytes / (1024 * 1024)).toFixed(1);
  console.log(
    `[publish-remote-assets] ${result.version}: ${result.targets.length} target(s), ` +
      `${result.files.length} file(s), ${megabytes} MB -> ${result.outDir}`,
  );
}
