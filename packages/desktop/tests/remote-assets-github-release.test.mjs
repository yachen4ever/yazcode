/**
 * 远程资源 GitHub Release 发布链路回归（上游 v4 Source Server 契约）：
 * 1) 发布脚本把 mock-cdn 的 `source-server-release.json` + `zcode-server-<target>.tar.gz`
 *    转成 GitHub Release 扁平资产（descriptor 固定名、归档 `zz-` 前缀、urls 重写）；
 * 2) 客户端 `resolveSourceServerReleaseAsset` 能按发布后的 descriptor 下载、校验并命中 `zz-` 归档。
 *
 * 运行：node --import tsx --test packages/desktop/tests/remote-assets-github-release.test.mjs
 * 契约见 packages/desktop/specs/remote-assets-github-release.md。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildGithubAssetLayout,
  toGithubArchiveName,
} from "../../../scripts/publish-remote-assets.mjs";
import { ZCODE_VERSION } from "../../shared/src/version.ts";
import { sourceServerReleaseDescriptorSchema } from "../../shared/src/source-server/release.ts";
import { resolveSourceServerReleaseAsset } from "../src/host/sourceServerReleaseResolver.ts";

const VERSION = ZCODE_VERSION;
const TARGETS = ["darwin-arm64", "linux-x64"];

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function addArchiveFixture(sourceDir, target, content) {
  const releaseDir = join(sourceDir, "releases", VERSION);
  mkdirSync(releaseDir, { recursive: true });
  const fileName = `zcode-server-${target}.tar.gz`;
  const archivePath = join(releaseDir, fileName);
  writeFileSync(archivePath, content);
  return {
    target,
    version: VERSION,
    fileName,
    sha256: sha256File(archivePath),
    sizeBytes: statSync(archivePath).size,
    urls: [fileName],
  };
}

function writeDescriptor(sourceDir, archives) {
  const releaseDir = join(sourceDir, "releases", VERSION);
  mkdirSync(releaseDir, { recursive: true });
  writeFileSync(
    join(releaseDir, "source-server-release.json"),
    `${JSON.stringify({ schemaVersion: 1, version: VERSION, archives }, null, 2)}\n`,
  );
}

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), "zcode-remote-assets-"));
  const sourceDir = join(root, "mock-cdn");
  const archives = [
    addArchiveFixture(sourceDir, "linux-x64", "linux-x64 archive\n"),
    addArchiveFixture(sourceDir, "darwin-arm64", "darwin-arm64 archive\n"),
  ];
  writeDescriptor(sourceDir, archives);
  return { root, sourceDir, archives };
}

test("publish script converts Source Server descriptor into flat GitHub release layout", () => {
  const { root, sourceDir } = createFixture();
  const outDir = join(root, "out");
  const result = buildGithubAssetLayout({ sourceDir, outDir, expectedVersion: VERSION });

  assert.deepEqual(result.targets, TARGETS);
  const descriptor = sourceServerReleaseDescriptorSchema.parse(
    JSON.parse(readFileSync(join(outDir, "source-server-release.json"), "utf8")),
  );
  assert.equal(descriptor.version, VERSION);
  assert.equal(descriptor.archives.length, 2);

  for (const archive of descriptor.archives) {
    const expectedName = `zz-zcode-server-${archive.target}.tar.gz`;
    assert.equal(toGithubArchiveName(archive.fileName), expectedName);
    assert.deepEqual(archive.urls, [expectedName], "descriptor.urls 必须指向扁平资产名");
    assert.equal(archive.fileName, `zcode-server-${archive.target}.tar.gz`);
    const published = join(outDir, expectedName);
    assert.ok(existsSync(published), `发布资产必须存在: ${expectedName}`);
    assert.equal(sha256File(published), archive.sha256, "扁平化不得改变文件内容与 sha256");
    assert.equal(statSync(published).size, archive.sizeBytes);
  }

  for (const name of readdirSync(outDir)) {
    assert.ok(!name.includes("/"), `asset 名不得含 /: ${name}`);
    assert.ok(!name.includes("+"), `asset 名不得含 +: ${name}`);
    if (name !== "source-server-release.json") {
      assert.ok(name.startsWith("zz-"), `归档资产必须带 zz- 排序前缀: ${name}`);
    }
  }
});

test("publish script supports target filtering", () => {
  const { root, sourceDir } = createFixture();
  const outDir = join(root, "out");
  const result = buildGithubAssetLayout({
    sourceDir,
    outDir,
    expectedVersion: VERSION,
    targets: ["linux-x64"],
  });

  assert.deepEqual(result.targets, ["linux-x64"]);
  const descriptor = JSON.parse(readFileSync(join(outDir, "source-server-release.json"), "utf8"));
  assert.deepEqual(
    descriptor.archives.map((archive) => archive.target),
    ["linux-x64"],
  );
  assert.ok(existsSync(join(outDir, "zz-zcode-server-linux-x64.tar.gz")));
  assert.ok(!existsSync(join(outDir, "zz-zcode-server-darwin-arm64.tar.gz")));
});

test("publish script rejects missing descriptor and missing archives", () => {
  const { root, sourceDir, archives } = createFixture();
  rmSync(join(sourceDir, "releases", VERSION, "source-server-release.json"));
  assert.throws(
    () =>
      buildGithubAssetLayout({ sourceDir, outDir: join(root, "out"), expectedVersion: VERSION }),
    /Source Server descriptor not found/u,
  );

  writeDescriptor(sourceDir, archives);
  rmSync(join(sourceDir, "releases", VERSION, archives[0].fileName));
  assert.throws(
    () =>
      buildGithubAssetLayout({ sourceDir, outDir: join(root, "out"), expectedVersion: VERSION }),
    /archive missing/u,
  );
});

test("publish script rejects descriptor/archive version, size and sha256 mismatches", () => {
  const { root, sourceDir, archives } = createFixture();
  const descriptorPath = join(sourceDir, "releases", VERSION, "source-server-release.json");

  writeFileSync(
    descriptorPath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        version: VERSION,
        archives: [{ ...archives[0], version: "0.0.0-other" }],
      },
      null,
      2,
    )}\n`,
  );
  assert.throws(
    () =>
      buildGithubAssetLayout({ sourceDir, outDir: join(root, "out"), expectedVersion: VERSION }),
    /version mismatch/u,
  );

  writeFileSync(
    descriptorPath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        version: VERSION,
        archives: [{ ...archives[0], sizeBytes: archives[0].sizeBytes + 1 }],
      },
      null,
      2,
    )}\n`,
  );
  assert.throws(
    () =>
      buildGithubAssetLayout({ sourceDir, outDir: join(root, "out"), expectedVersion: VERSION }),
    /archive size mismatch/u,
  );

  writeFileSync(
    descriptorPath,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        version: VERSION,
        archives: [{ ...archives[0], sha256: "0".repeat(64) }],
      },
      null,
      2,
    )}\n`,
  );
  assert.throws(
    () =>
      buildGithubAssetLayout({ sourceDir, outDir: join(root, "out"), expectedVersion: VERSION }),
    /archive sha256 mismatch/u,
  );
});

test("published descriptor is consumed by the Source Server resolver", async () => {
  const { root, sourceDir } = createFixture();
  const outDir = join(root, "out");
  buildGithubAssetLayout({ sourceDir, outDir, expectedVersion: VERSION });

  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1").pathname);
    const target = join(outDir, ...pathname.split("/").filter(Boolean));
    if (!target.startsWith(outDir) || !existsSync(target) || !statSync(target).isFile()) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { "content-type": "application/octet-stream" });
    response.end(readFileSync(target));
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  try {
    const asset = await resolveSourceServerReleaseAsset(
      { platform: "linux", arch: "x64", installed: false },
      {
        remoteCdnBaseUrls: [`http://127.0.0.1:${address.port}`],
        remoteCacheDir: join(root, "cache"),
      },
      { kind: "ssh", host: "example.test", username: "tester" },
      undefined,
    );

    assert.equal(asset.target, "linux-x64");
    assert.equal(asset.version, VERSION);
    assert.ok(asset.urls.some((url) => url.endsWith("zz-zcode-server-linux-x64.tar.gz")));
    assert.equal(
      readFileSync(asset.localArchivePath, "utf8"),
      "linux-x64 archive\n",
      "客户端必须按 descriptor 命中并下载 zz- 归档",
    );
  } finally {
    await new Promise((resolveClose, rejectClose) =>
      server.close((error) => (error ? rejectClose(error) : resolveClose())),
    );
  }
});
