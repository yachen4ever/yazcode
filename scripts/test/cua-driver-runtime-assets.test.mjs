import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import {
  createNodeReplHostBuildIdentity,
  cuaNativePackage,
  cuaRuntimeRequiredPaths,
  verifyPackagedCuaDriverRuntime,
} from "../cua-driver-runtime-assets.mjs";

const PE_MACHINE_BY_ARCH = { x64: 0x8664, arm64: 0xaa64 };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function createPeBytes(machine) {
  const bytes = Buffer.alloc(0x100);
  bytes.write("MZ", 0, "ascii");
  bytes.writeUInt32LE(0x80, 0x3c);
  bytes.write("PE\u0000\u0000", 0x80, "binary");
  bytes.writeUInt16LE(machine, 0x84);
  return bytes;
}

async function createFixture({ platform = "win32", arch = "x64" } = {}) {
  const root = await mkdtemp(join(tmpdir(), "zcode-cua-driver-assets-"));
  const resourcesDir = join(root, "resources");
  const pluginRoot = join(resourcesDir, "glm", "packages", "node-repl-host");
  const nativeName = cuaNativePackage(platform, arch);
  const versions = {
    sdk: "0.28.2",
    ubjsCore: "0.31.0-3",
    ubjsNode: "0.31.0-3",
  };
  const noticeText = "# Cua Driver Node runtime notice\nMozilla Public License 2.0\n";
  const noticeHash = sha256(Buffer.from(noticeText));
  const packageNames = ["@trycua/cua-driver", nativeName, "@ubjs/core", "@ubjs/node"];
  const noticesText = [
    "Third-party notices",
    ...packageNames.map((name) => `- ${name}@${versions.sdk} — test license entry`),
    "Mozilla Public License Version 2.0",
  ].join("\n");
  const inventoryPath = join(root, "inventory.json");
  const write = async (relativePath, contents) => {
    const target = join(pluginRoot, relativePath);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, contents);
  };
  const writeJson = async (relativePath, value) =>
    write(relativePath, `${JSON.stringify(value, null, 2)}\n`);
  const base = "dist/mcp/node_modules";

  for (const relativePath of cuaRuntimeRequiredPaths(platform, arch)) {
    await write(relativePath, "placeholder\n");
  }
  const library =
    platform === "win32"
      ? "cua_driver_sdk.dll"
      : platform === "darwin"
        ? "libcua_driver_sdk.dylib"
        : "libcua_driver_sdk.so";
  for (const file of [`${nativeName}/${library}`, `${nativeName}/cua_driver_node_runtime.node`]) {
    if (platform === "win32") {
      await write(`${base}/${file}`, createPeBytes(PE_MACHINE_BY_ARCH[arch]));
    } else {
      await write(`${base}/${file}`, Buffer.from([0x7f, 0x45, 0x4c, 0x46]));
    }
  }
  await write(`${base}/${nativeName}/node-runtime-NOTICE.md`, noticeText);
  await writeJson(`${base}/@trycua/cua-driver/package.json`, {
    name: "@trycua/cua-driver",
    version: versions.sdk,
    dependencies: {
      "@ubjs/core": versions.ubjsCore,
      "@ubjs/node": versions.ubjsNode,
    },
  });
  await writeJson(`${base}/${nativeName}/package.json`, {
    name: nativeName,
    version: versions.sdk,
  });
  await writeJson(`${base}/@ubjs/core/package.json`, {
    name: "@ubjs/core",
    version: versions.ubjsCore,
  });
  await writeJson(`${base}/@ubjs/node/package.json`, {
    name: "@ubjs/node",
    version: versions.ubjsNode,
  });
  await writeFile(join(resourcesDir, "THIRD-PARTY-NOTICES.md"), noticesText);
  await writeFile(
    inventoryPath,
    `${JSON.stringify(
      {
        noticesSha256: sha256(Buffer.from(noticesText)),
        packages: [
          { name: "@trycua/cua-driver", version: versions.sdk, license: "MIT", notices: [] },
          {
            name: nativeName,
            version: versions.sdk,
            license: "MIT AND MPL-2.0",
            notices: [{ member: "node-runtime-NOTICE.md", sha256: noticeHash }],
          },
          { name: "@ubjs/core", version: versions.ubjsCore, license: "MPL-2.0", notices: [] },
          { name: "@ubjs/node", version: versions.ubjsNode, license: "MPL-2.0", notices: [] },
        ],
      },
      null,
      2,
    )}\n`,
  );
  return {
    root,
    resourcesDir,
    inventoryPath,
    pluginRoot,
    base,
    nativeName,
    noticesPath: join(resourcesDir, "THIRD-PARTY-NOTICES.md"),
    async cleanup() {
      await rm(root, { recursive: true, force: true });
    },
  };
}

test("verifies a packaged trycua runtime against assets, PE architecture, notices, and inventory", async () => {
  const fixture = await createFixture({ platform: "win32", arch: "x64" });
  try {
    const result = await verifyPackagedCuaDriverRuntime({
      resourcesDir: fixture.resourcesDir,
      platform: "win32",
      arch: "x64",
      inventoryPath: fixture.inventoryPath,
    });
    assert.equal(result.sdkVersion, "0.28.2");
    assert.equal(result.nativePackage, "@trycua/cua-driver-win32-x64-msvc");
  } finally {
    await fixture.cleanup();
  }
});

test("rejects missing, symlinked, wrong-architecture, and unregistered runtime assets", async () => {
  const missing = await createFixture({ platform: "win32", arch: "x64" });
  try {
    await rm(join(missing.pluginRoot, missing.base, missing.nativeName, "cua_driver_sdk.dll"));
    await assert.rejects(
      verifyPackagedCuaDriverRuntime({
        resourcesDir: missing.resourcesDir,
        platform: "win32",
        arch: "x64",
        inventoryPath: missing.inventoryPath,
      }),
      /Missing CUA runtime asset/u,
    );
  } finally {
    await missing.cleanup();
  }

  const symlinkFixture = await createFixture({ platform: "win32", arch: "x64" });
  try {
    const target = join(symlinkFixture.pluginRoot, "real-runtime.bin");
    const nodePath = join(
      symlinkFixture.pluginRoot,
      symlinkFixture.base,
      symlinkFixture.nativeName,
      "cua_driver_node_runtime.node",
    );
    await writeFile(target, createPeBytes(PE_MACHINE_BY_ARCH.x64));
    await rm(nodePath);
    await symlink(target, nodePath);
    await assert.rejects(
      verifyPackagedCuaDriverRuntime({
        resourcesDir: symlinkFixture.resourcesDir,
        platform: "win32",
        arch: "x64",
        inventoryPath: symlinkFixture.inventoryPath,
      }),
      /Invalid CUA runtime asset/u,
    );
  } finally {
    await symlinkFixture.cleanup();
  }

  const wrongArch = await createFixture({ platform: "win32", arch: "x64" });
  try {
    await writeFile(
      join(wrongArch.pluginRoot, wrongArch.base, wrongArch.nativeName, "cua_driver_sdk.dll"),
      createPeBytes(PE_MACHINE_BY_ARCH.arm64),
    );
    await assert.rejects(
      verifyPackagedCuaDriverRuntime({
        resourcesDir: wrongArch.resourcesDir,
        platform: "win32",
        arch: "x64",
        inventoryPath: wrongArch.inventoryPath,
      }),
      /PE machine mismatch/u,
    );
  } finally {
    await wrongArch.cleanup();
  }

  const noticeMismatch = await createFixture({ platform: "win32", arch: "x64" });
  try {
    await writeFile(
      join(
        noticeMismatch.pluginRoot,
        noticeMismatch.base,
        noticeMismatch.nativeName,
        "node-runtime-NOTICE.md",
      ),
      "tampered\n",
    );
    await assert.rejects(
      verifyPackagedCuaDriverRuntime({
        resourcesDir: noticeMismatch.resourcesDir,
        platform: "win32",
        arch: "x64",
        inventoryPath: noticeMismatch.inventoryPath,
      }),
      /node-runtime-NOTICE\.md hash mismatch/u,
    );
  } finally {
    await noticeMismatch.cleanup();
  }

  const missingNoticeEntry = await createFixture({ platform: "win32", arch: "x64" });
  try {
    const noticesPath = missingNoticeEntry.noticesPath;
    await writeFile(
      noticesPath,
      (await readFile(noticesPath, "utf8")).replace(
        "Mozilla Public License Version 2.0",
        "removed",
      ),
    );
    await assert.rejects(
      verifyPackagedCuaDriverRuntime({
        resourcesDir: missingNoticeEntry.resourcesDir,
        platform: "win32",
        arch: "x64",
        inventoryPath: missingNoticeEntry.inventoryPath,
      }),
      /differs from third-party inventory/u,
    );
  } finally {
    await missingNoticeEntry.cleanup();
  }
});

test("build identity changes when server or staged runtime content changes", async () => {
  const fixture = await createFixture({ platform: "win32", arch: "x64" });
  try {
    const mcpDirectory = join(fixture.pluginRoot, "dist", "mcp");
    await writeFile(join(mcpDirectory, "server.js"), "bundle-v1");

    const first = JSON.parse(await createNodeReplHostBuildIdentity({ mcpDirectory }));
    assert.equal(first.cuaHelperBuildId, "");
    assert.match(first.serverSha256, /^[a-f0-9]{64}$/u);
    assert.match(first.runtimeSha256, /^[a-f0-9]{64}$/u);

    await writeFile(join(mcpDirectory, "server.js"), "bundle-v2");
    const changedServer = JSON.parse(await createNodeReplHostBuildIdentity({ mcpDirectory }));
    assert.notEqual(changedServer.serverSha256, first.serverSha256);
    assert.equal(changedServer.runtimeSha256, first.runtimeSha256);

    await writeFile(join(fixture.pluginRoot, fixture.base, "extra-runtime.txt"), "extra\n");
    const changedRuntime = JSON.parse(await createNodeReplHostBuildIdentity({ mcpDirectory }));
    assert.equal(changedRuntime.serverSha256, changedServer.serverSha256);
    assert.notEqual(changedRuntime.runtimeSha256, first.runtimeSha256);
  } finally {
    await fixture.cleanup();
  }
});
