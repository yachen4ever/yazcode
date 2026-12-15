// CUA 原生运行时资产暂存：把 `@trycua/cua-driver`（SDK JS + 平台原生库）拷进
// node-repl-host 的 `dist/mcp/node_modules`，使打包后的 node_repl server 能按标准
// Node 解析规则 `import("@trycua/cua-driver")` 加载真实现（见 zcode-cua/platform.js）。
//
// 来源：axiom-desu/ZCodium@main 的 scripts/cua-driver-runtime-assets.mjs（Apache-2.0）。
// YazCode 移植差异：
// - 不依赖 `@zcode/shared/builtin-plugin-assets`，常量内联（本仓库 bootstrap 未引入该模块）；
// - `third-party/cua-driver/NOTICE.md` 在本仓库不存在（红线：不改 third-party/），
//   该 NOTICE 存在时才拷贝为 dist/mcp/CUA-NOTICES.md；许可/声明以 third-party/inventory.json
//   与随包 THIRD-PARTY-NOTICES.md 为准，node-runtime-NOTICE.md 由 verifyPackagedCuaDriverRuntime
//   在打包后校验哈希与台账一致。

import { createHash } from "node:crypto";
import { cp, lstat, readdir, readFile, rm } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

const repositoryRoot = resolve(import.meta.dirname, "..");
const PE_MACHINE_BY_ARCH = { x64: 0x8664, arm64: 0xaa64 };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** node_repl 宿主内为 CUA 运行时保留的依赖子树（bootstrap seed 的 runtimeSubtrees 同值）。 */
export const CUA_RUNTIME_MODULES_PATH = "dist/mcp/node_modules";

/** 目标平台对应的 cua-driver 原生包名（与 @trycua/cua-driver 的 optionalDependencies 对齐）。 */
export function cuaNativePackage(platform, arch) {
  if (!["linux", "win32", "darwin"].includes(platform) || !["x64", "arm64"].includes(arch)) {
    throw new Error(`Unsupported CUA target: ${platform}-${arch}`);
  }
  const suffix = platform === "linux" ? "-gnu" : platform === "win32" ? "-msvc" : "";
  return `@trycua/cua-driver-${platform}-${arch}${suffix}`;
}

/**
 * 暂存产物必须齐备的文件清单。seed 侧（bootstrap/official-plugin-definitions.ts）用同一份
 * 逻辑做首启校验；两边必须同步维护。
 */
export function cuaRuntimeRequiredPaths(platform, arch) {
  const native = cuaNativePackage(platform, arch);
  const library =
    platform === "win32"
      ? "cua_driver_sdk.dll"
      : platform === "darwin"
        ? "libcua_driver_sdk.dylib"
        : "libcua_driver_sdk.so";
  return [
    "@trycua/cua-driver/package.json",
    "@trycua/cua-driver/dist/index.js",
    "@trycua/cua-driver/dist/native/node-runtime.js",
    "@ubjs/core/package.json",
    "@ubjs/core/dist/esm/index.js",
    "@ubjs/node/package.json",
    "@ubjs/node/typescript/dist/resolve-lib.js",
    `${native}/package.json`,
    `${native}/${library}`,
    `${native}/cua_driver_node_runtime.node`,
    `${native}/node-runtime-NOTICE.md`,
  ].map((path) => `${CUA_RUNTIME_MODULES_PATH}/${path}`);
}

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

async function listRegularFiles(directory, relativeDirectory = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  const files = [];
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await listRegularFiles(fullPath, relativePath)));
    } else if (entry.isFile()) {
      files.push({ path: relativePath, fullPath });
    }
  }
  return files;
}

export async function hashCuaDriverRuntimeFiles(mcpDirectory) {
  const modulesRoot = join(mcpDirectory, "node_modules");
  const files = await listRegularFiles(modulesRoot);
  if (files.length === 0) {
    throw new Error(`Missing CUA runtime assets: ${modulesRoot}`);
  }
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(sha256(await readFile(file.fullPath)));
    hash.update("\n");
  }
  return hash.digest("hex");
}

/**
 * 写出/读取用于官方插件缓存失效判断的构建身份：
 * - cuaHelperBuildId 仅上游闭源 Helper 构建有值，本仓为空串；
 * - serverSha256 + runtimeSha256 覆盖 server.js 与暂存 trycua 运行时内容，
 *   同版本升级只要任一字节变化就触发重新 seed（见 docs/specs/computer-use-runtime.md）。
 */
export async function createNodeReplHostBuildIdentity({
  mcpDirectory,
  serverPath = join(mcpDirectory, "server.js"),
  cuaHelperBuildId = "",
}) {
  const serverSha256 = sha256(await readFile(serverPath));
  const runtimeSha256 = await hashCuaDriverRuntimeFiles(mcpDirectory);
  return `${JSON.stringify({ cuaHelperBuildId, serverSha256, runtimeSha256 })}\n`;
}

/** 构建期专用：保持 SDK 的原生 loader 与标准 npm 解析，不做任何打包内联。 */
export async function stageCuaDriverRuntime(pluginRoot, options = {}) {
  await stageCuaDriverRuntimeFiles(join(pluginRoot, dirname(CUA_RUNTIME_MODULES_PATH)), options);
}

export async function stageCuaDriverRuntimeFiles(
  mcpDirectory,
  {
    platform = process.platform,
    arch = process.arch,
    sourceModules = join(repositoryRoot, "node_modules"),
  } = {},
) {
  const native = cuaNativePackage(platform, arch);
  const expected = (await readJson(join(repositoryRoot, "packages/zcode-cua/package.json")))
    .dependencies["@trycua/cua-driver"];
  const sdk = await readJson(join(sourceModules, "@trycua/cua-driver/package.json"));
  const packages = new Map([
    ["@trycua/cua-driver", expected],
    [native, expected],
    ["@ubjs/core", sdk.dependencies["@ubjs/core"]],
    ["@ubjs/node", sdk.dependencies["@ubjs/node"]],
  ]);
  // 构建期守卫：SDK 与原生包版本错配时立即失败，禁止靠开发目录的旧依赖兜底
  //（原 bundle 内联 SDK 后丢失原生包定位，正是这类漂移的事故来源）。
  for (const [name, version] of packages) {
    const manifest = await readJson(join(sourceModules, name, "package.json"));
    if (manifest.name !== name || manifest.version !== version) {
      throw new Error(`CUA runtime version mismatch: ${name}, expected ${version}`);
    }
  }
  const modules = join(mcpDirectory, "node_modules");
  // 交叉打包必须清理上一个目标的原生库，不能把构建机平台带入安装包。
  await rm(modules, { recursive: true, force: true });
  for (const name of packages.keys()) {
    const source = join(sourceModules, name);
    await cp(source, join(modules, name), {
      recursive: true,
      dereference: true,
      filter: (path) => path === source || basename(path) !== "node_modules",
    });
  }
  // third-party/cua-driver/NOTICE.md 仅在仓库存在时拷贝（见文件头说明）。
  const noticeSource = join(repositoryRoot, "third-party/cua-driver/NOTICE.md");
  await cp(noticeSource, join(mcpDirectory, "CUA-NOTICES.md"), { force: true }).catch((error) => {
    if (error?.code !== "ENOENT") throw error;
  });
  await validateCuaDriverRuntimeFiles(mcpDirectory, { platform, arch });
}

export async function validateCuaDriverRuntime(pluginRoot, target) {
  await validateCuaDriverRuntimeFiles(join(pluginRoot, dirname(CUA_RUNTIME_MODULES_PATH)), target);
}

async function validateCuaDriverRuntimeFiles(mcpDirectory, { platform, arch }) {
  for (const path of cuaRuntimeRequiredPaths(platform, arch)) {
    const stagedPath = join(mcpDirectory, relative(dirname(CUA_RUNTIME_MODULES_PATH), path));
    const entry = await lstat(stagedPath).catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!entry) throw new Error(`Missing CUA runtime asset: ${path}`);
    if (entry.isSymbolicLink() || !entry.isFile() || !entry.size) {
      throw new Error(`Invalid CUA runtime asset (must be a non-empty regular file): ${path}`);
    }
  }
}

function parsePeMachine(bytes, label) {
  if (bytes.length < 0x40 || bytes.toString("ascii", 0, 2) !== "MZ") {
    throw new Error(`Invalid PE header for CUA runtime asset: ${label}`);
  }
  const peOffset = bytes.readUInt32LE(0x3c);
  if (
    peOffset > bytes.length - 6 ||
    bytes.toString("binary", peOffset, peOffset + 4) !== "PE\u0000\u0000"
  ) {
    throw new Error(`Invalid PE header for CUA runtime asset: ${label}`);
  }
  return bytes.readUInt16LE(peOffset + 4);
}

async function readPackageManifest(modulesRoot, packageName) {
  const manifestPath = join(modulesRoot, ...packageName.split("/"), "package.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (manifest.name !== packageName || typeof manifest.version !== "string" || !manifest.version) {
    throw new Error(`Invalid CUA runtime package manifest: ${packageName}`);
  }
  return manifest;
}

/**
 * 打包后校验 trycua 运行时资产与许可台账：
 * - 必需文件存在、非符号链接、非空（含 node-runtime-NOTICE.md）；
 * - SDK / 原生平台包 / @ubjs 版本一致，并与本仓 @zcode/zcode-cua 声明一致；
 * - Windows 原生 .node/.dll 的 PE machine 匹配目标架构；
 * - 随包 node-runtime-NOTICE.md 和 THIRD-PARTY-NOTICES.md 与 third-party/inventory.json 一致，
 *   且 notices 覆盖 @trycua/@ubjs 包名与 MPL-2.0 文本。
 */
export async function verifyPackagedCuaDriverRuntime({
  resourcesDir,
  pluginRelativePath = "glm/packages/node-repl-host",
  platform = process.platform,
  arch = process.arch,
  inventoryPath = join(repositoryRoot, "third-party/inventory.json"),
  noticesPath = resourcesDir ? join(resourcesDir, "THIRD-PARTY-NOTICES.md") : undefined,
  expectedVersion,
} = {}) {
  if (typeof resourcesDir !== "string" || !isAbsolute(resourcesDir)) {
    throw new Error("[cua-driver-runtime-assets] resourcesDir must be absolute");
  }
  const mcpDirectory = join(resourcesDir, pluginRelativePath, dirname(CUA_RUNTIME_MODULES_PATH));
  const modulesRoot = join(resourcesDir, pluginRelativePath, CUA_RUNTIME_MODULES_PATH);
  const nativePackage = cuaNativePackage(platform, arch);
  await validateCuaDriverRuntimeFiles(mcpDirectory, { platform, arch });

  const [sdkManifest, nativeManifest, ubjsCoreManifest, ubjsNodeManifest] = await Promise.all([
    readPackageManifest(modulesRoot, "@trycua/cua-driver"),
    readPackageManifest(modulesRoot, nativePackage),
    readPackageManifest(modulesRoot, "@ubjs/core"),
    readPackageManifest(modulesRoot, "@ubjs/node"),
  ]);
  const cuaManifest = JSON.parse(
    await readFile(join(repositoryRoot, "packages/zcode-cua/package.json"), "utf8"),
  );
  const expectedSdkVersion = expectedVersion ?? cuaManifest.dependencies?.["@trycua/cua-driver"];
  if (expectedSdkVersion && sdkManifest.version !== expectedSdkVersion) {
    throw new Error(
      `CUA runtime SDK version mismatch: expected ${expectedSdkVersion}, got ${sdkManifest.version}`,
    );
  }
  if (nativeManifest.version !== sdkManifest.version) {
    throw new Error(
      `CUA runtime native package version mismatch: ${nativePackage}@${nativeManifest.version} vs @trycua/cua-driver@${sdkManifest.version}`,
    );
  }
  const expectedUbjsCore = sdkManifest.dependencies?.["@ubjs/core"];
  const expectedUbjsNode = sdkManifest.dependencies?.["@ubjs/node"];
  if (
    (expectedUbjsCore && ubjsCoreManifest.version !== expectedUbjsCore) ||
    (expectedUbjsNode && ubjsNodeManifest.version !== expectedUbjsNode)
  ) {
    throw new Error("CUA runtime @ubjs dependency version mismatch");
  }

  if (platform === "win32") {
    const expectedMachine = PE_MACHINE_BY_ARCH[arch];
    if (!expectedMachine) throw new Error(`Unsupported Windows CUA arch: ${arch}`);
    const nativeDir = join(modulesRoot, ...nativePackage.split("/"));
    const artifacts = [
      ["cua_driver_node_runtime.node", join(nativeDir, "cua_driver_node_runtime.node")],
      ["cua_driver_sdk.dll", join(nativeDir, "cua_driver_sdk.dll")],
    ];
    const artifactsRead = await Promise.all(
      artifacts.map(async ([label, path]) => [label, await readFile(path)]),
    );
    for (const [label, bytes] of artifactsRead) {
      const machine = parsePeMachine(bytes, label);
      if (machine !== expectedMachine) {
        throw new Error(
          `CUA runtime PE machine mismatch for ${label}: expected 0x${expectedMachine.toString(16)}, got 0x${machine.toString(16)}`,
        );
      }
    }
  }

  const inventory = JSON.parse(await readFile(inventoryPath, "utf8"));
  const inventoryPackages = Array.isArray(inventory.packages) ? inventory.packages : [];
  const requireInventoryEntry = (name, version) => {
    const entry = inventoryPackages.find(
      (candidate) => candidate?.name === name && candidate?.version === version,
    );
    if (!entry) {
      throw new Error(`CUA runtime package missing from third-party inventory: ${name}@${version}`);
    }
    return entry;
  };
  requireInventoryEntry("@trycua/cua-driver", sdkManifest.version);
  requireInventoryEntry("@ubjs/core", ubjsCoreManifest.version);
  requireInventoryEntry("@ubjs/node", ubjsNodeManifest.version);
  const nativeEntry = requireInventoryEntry(nativePackage, nativeManifest.version);
  const expectedNoticeHash = Array.isArray(nativeEntry.notices)
    ? nativeEntry.notices.find((notice) => notice?.member === "node-runtime-NOTICE.md")?.sha256
    : undefined;
  if (!expectedNoticeHash) {
    throw new Error(
      `CUA runtime node-runtime-NOTICE.md is not registered in third-party inventory: ${nativePackage}`,
    );
  }
  const packagedNotice = await readFile(
    join(modulesRoot, ...nativePackage.split("/"), "node-runtime-NOTICE.md"),
  );
  if (sha256(packagedNotice) !== expectedNoticeHash) {
    throw new Error(`CUA runtime node-runtime-NOTICE.md hash mismatch for ${nativePackage}`);
  }

  if (!noticesPath) throw new Error("[cua-driver-runtime-assets] noticesPath is required");
  const noticesBytes = await readFile(noticesPath);
  if (inventory.noticesSha256 && sha256(noticesBytes) !== inventory.noticesSha256) {
    throw new Error("Packaged THIRD-PARTY-NOTICES.md differs from third-party inventory");
  }
  const noticesText = noticesBytes.toString("utf8");
  for (const name of ["@trycua/cua-driver", nativePackage, "@ubjs/core", "@ubjs/node"]) {
    if (!noticesText.includes(name)) {
      throw new Error(`Packaged THIRD-PARTY-NOTICES.md is missing entry for ${name}`);
    }
  }
  if (!noticesText.includes("Mozilla Public License Version 2.0")) {
    throw new Error("Packaged THIRD-PARTY-NOTICES.md is missing MPL-2.0 license text");
  }

  return {
    mcpDirectory,
    modulesRoot,
    nativePackage,
    sdkVersion: sdkManifest.version,
  };
}
