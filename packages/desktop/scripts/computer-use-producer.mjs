import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

/**
 * 判定当前安装的 `@zcode/zcode-cua` 是闭源真实 producer 还是开源占位包。
 *
 * 闭源构建使用 workspace 内 `packages/zcode-cua` 的真实 producer；开源导出把该目录整体换成占位包，
 * 占位包在 package.json 声明 `zcodeCuaPlaceholder: true`，所有能力 fail-closed。
 * 开发、构建与打包里只服务于真实 Computer Use 的步骤（构建 Helper、暂存插件原生依赖、
 * Windows Helper 资源、打包后的 Helper 校验）都以本判定为门，检测不到真实 producer 时跳过，
 * 不能因为缺少私有产物让开源树的入口失败。规范见 docs/desktop/computer-use-producer-detection.md。
 *
 * 构建配置（electron-builder、tsup）同步求值，这里只做一次小文件同步读取。
 */
export function readComputerUseProducer({ desktopPackageRoot }) {
  // 从桌面包向上查找最近的安装：闭源 hoisted 布局在仓库根，开源占位包链接在桌面包下。
  for (let dir = resolve(desktopPackageRoot); ; dir = dirname(dir)) {
    const manifestPath = resolve(dir, "node_modules", "@zcode", "zcode-cua", "package.json");
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      return {
        installed: true,
        placeholder: manifest.zcodeCuaPlaceholder === true,
        manifest,
        packageRoot: dirname(manifestPath),
      };
    }
    if (dirname(dir) === dir) return { installed: false, placeholder: false };
  }
}

export function isRealComputerUseProducerInstalled({ desktopPackageRoot }) {
  const producer = readComputerUseProducer({ desktopPackageRoot });
  return producer.installed && !producer.placeholder;
}

/**
 * Windows Computer Use Helper 资产契约（上游 v4 真实 producer 在 package.json 声明
 * `zcodeCuaRuntime: {schema:1, windows:{entry, nativeAddon}}`）。本仓保留的是 JS CUA runtime
 * （Windows 走 CLI 插件的原生绑定），没有这套 native helper 资产，因此 Windows Helper 的
 * 构建/打包必须以该契约是否存在为门；缺失时跳过，不能因缺少私有产物让发布构建失败。
 * 与 `isRealComputerUseProducerInstalled` 分开：后者仍用于 macOS Helper（本仓真实提供）。
 */
export function hasWindowsComputerUseHelperContract({ desktopPackageRoot }) {
  const producer = readComputerUseProducer({ desktopPackageRoot });
  if (!producer.installed || producer.placeholder) return false;
  const contract = producer.manifest?.zcodeCuaRuntime;
  if (!contract || typeof contract !== "object") return false;
  const windows = contract.windows;
  return (
    contract.schema === 1 &&
    !!windows &&
    typeof windows === "object" &&
    typeof windows.entry === "string" &&
    typeof windows.nativeAddon === "string"
  );
}
