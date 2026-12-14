# 远程资源：GitHub Release 发布与自建源加载

审计版不把 remote runtime 打进安装包，也不默认连官方 CDN。发布方可以把 mock-cdn 的产物以扁平布局发布到 GitHub Release，客户端用显式自建源（`ZCODE_REMOTE_ASSET_CDN_BASE_URL`）加载。源解析与官方开关的解耦见 [official-service-switches.md](../../services/specs/official-service-switches.md)。

## 契约现状（上游 v4 Source Server）

- **构建**：`pnpm prepare:remote-assets`（`@zcode/server-cli` 的 `stage:remote-assets`）按 target 产出 `packages/desktop/mock-cdn/releases/<version>/zcode-server-<target>.tar.gz`，并由 `collectSourceServerRemoteReleaseArchives` 汇总 `source-server-release.json`（schema：`version` + `archives[{target,version,fileName,sha256,sizeBytes,urls}]`）。
- **发布布局转换**：`scripts/publish-remote-assets.mjs` 是唯一 owner，读取该 descriptor 并输出 GitHub Release 扁平资产：
  - `source-server-release.json`：固定文件名（客户端按该名探测），`archives[].urls` 重写为扁平资产名；
  - `zz-zcode-server-<target>.tar.gz`：归档统一加 `zz-` 排序前缀。
- **旧组件布局退役**：`manifest-<arch>.json` + `components/<platform>/<component>/...` 不再由发布链产出。静态消费链审计：旧的 `connectRemote` / `deployServer`（`packages/server/src/remote/connect.ts` / `deploy.ts`）在生产代码中无导入点，桌面连接走 `connectSourceServerTarget` / `connectDesktopSourceServer` 的新 descriptor 路径；`remoteAssetCache.ts` 仅保留给历史 Release 的只读兼容，不再作为新发布的产物契约。

## 消费链

- 桌面/手机远端连接：`packages/desktop/src/host/index.ts` 的 `connectSourceServerTarget` / `connectDesktopSourceServer` → `resolveSourceServerReleaseAsset`（`sourceServerReleaseResolver.ts`）→ 拉取 `source-server-release.json` → 按 `archives[].urls` 下载 `zz-zcode-server-<target>.tar.gz` → 校验 `sha256`/`sizeBytes` → 物化到本地 cache。
- 开发态内容寻址：`sourceServerArtifactPolicy=development-content-addressed` 只读本轮 mock-cdn 的本地 descriptor/archive；缺失时明确失败，不回落 CDN。
- 旧组件缓存 `remoteAssetCache.ts` 仍被旧 `deployServer` 链路引用，但该链路无生产调用点；新发布不再生成其所需资产。

## 版本对齐

- descriptor 的 `version` 必须等于桌面 app 的 `ZCODE_VERSION`（客户端在 `readDescriptor` 强校验）；每个 archive 的 `version` 也必须等于 descriptor 版本。
- `prepare:remote-assets` 在 `ZCODE_APP_VERSION` 与根 `package.json` 版本不一致时 fail-closed（staging 的 appVersion 取 package.json，上游契约不改），避免发布客户端版本校验必拒的资产。
- 发布脚本以 `--version` > `ZCODE_APP_VERSION`（CI 审计版本）> 根 `package.json` 的优先级解析目标版本；CI 的 `remote-assets` job 必须携带与 `desktop` job 相同的 `ZCODE_APP_VERSION`。
- server bundle 的内部版本同样必须一致（部署后按 `zcode-server.cjs --version` 比较），否则每次连接都会判定版本不匹配并重新部署。

## 扁平命名契约

- GitHub Release 的 asset 名不允许 `/`；归档必须压成单段文件名。
- descriptor 固定为 `source-server-release.json`（不加重命名前缀）；归档统一 `zz-zcode-server-<target>.tar.gz`。`zz-` 在 `yazcode-*` 之后（第二个字符 `z` > `c`），把 remote assets 沉到发布页最后，安装包与更新元数据保持在前。
- `archives[].fileName` 保持上游契约的 `zcode-server-<target>.tar.gz`（客户端 cache 命名与身份校验依赖它）；仅 `urls` 指向 `zz-` 扁平名。
- 发布脚本对每个归档复验 `sizeBytes` 与 `sha256`，并拒绝重复 target、非法文件名、descriptor/archive 版本不一致；复制前复验，避免把损坏或被替换的文件以“同名可信制品”发出去。
- 脚本在开始前重建输出目录，并拒绝输出目录包含源目录或仓库根。

## tag 与寻址假设

- 发布到 app release 的 tag（`v<version>`，如 `v26.6.0`）。
- 客户端 base = `https://github.com/<owner>/<repo>/releases/download/<tag>`：
  - descriptor：`<base>/source-server-release.json`；
  - 归档：`<base>/zz-zcode-server-<target>.tar.gz`（由 descriptor 的 `urls` 给出，客户端不硬编码归档名）。
  - descriptor 的 `version` 与当前 app 版本不一致时，加载器按原有校验拒绝，避免把旧版本资源装入新客户端。

## 开箱即用（构建内置源）

- release workflow 构建桌面端时注入 `YAZCODE_REMOTE_ASSET_CDN_BASE_URL`（本仓库该 tag 的 `releases/download/<tag>`），编译期写入 main 进程；安装版开箱即可连接 WSL/SSH，不需要用户配置环境变量。
- `resolveRemoteCdnBaseUrls` 解析优先级：用户显式 `ZCODE_REMOTE_ASSET_CDN_BASE_URL` > 构建内置源 > 官方 CDN（仅此路径受 marketplace 开关控制）。内置源与用户源都属自有分发，不经过官方服务开关与官方出口策略。
- fork 构建时地址由 `github.repository` 决定，天然指向 fork 自己的 Release 资产。
- dev/本地构建不注入内置源，仍走 mock-cdn 或显式配置。

## CI

- release workflow 的 `remote-assets` job：`pnpm prepare:remote-assets` → `node scripts/publish-remote-assets.mjs --out dist/remote-assets-github` → `gh release upload <tag> --clobber`（带重试）。
- 失败语义与 CLI / 桌面包一致：任一产物上传失败则 release 保持 draft；`build_artifacts=false` 时跳过。

## 验收

1. 发布脚本单测：descriptor 版本/target 校验、`zz-` 扁平归档名、`urls` 重写、`sha256`/`sizeBytes` 复验、target 过滤、缺失/不匹配报错。
2. 消费链路测试：本地 HTTP 服务发布布局，`resolveSourceServerReleaseAsset` 按 descriptor 命中并下载 `zz-` 归档，校验后物化。
3. `pnpm typecheck`、`pnpm lint`、架构检查通过；release workflow YAML 语法合法。
4. 版本对齐：`ZCODE_APP_VERSION=<audit 版本>` 构建出的 descriptor 与归档 `version` 一致，server bundle 的 `--version` 输出也等于该版本；未设置时回退 `package.json` 版本。
5. 开箱即用：`YAZCODE_REMOTE_ASSET_CDN_BASE_URL` 注入后，发布版无需任何用户配置即可解析出远程资源源；用户显式 `ZCODE_REMOTE_ASSET_CDN_BASE_URL` 仍优先于内置源。
