import { describe, expect, it } from "vitest";
import desktopBuilderConfig from "../electron-builder.config.js";
import { resolveDesktopProductIdentity } from "../scripts/desktop-product-identity.mjs";

// Linux 打包目标契约（审计发行）：只产出 AppImage 与 deb。
// latest.yml / electron-updater 在 Linux 上固定以 AppImage 作为更新产物，
// scripts/upload-oss.sh 也按 AppImage 解析更新元数据，因此 AppImage 必须保留。
describe("electron-builder Linux 打包目标", () => {
  it("prerelease 也生成统一的 latest.yml", () => {
    expect(desktopBuilderConfig.detectUpdateChannel).toBe(false);
  });

  it("Linux 只产出 AppImage 与 deb 安装包（审计发行）", () => {
    const targets = desktopBuilderConfig.linux?.target ?? [];

    expect(targets).toEqual(["AppImage", "deb"]);
  });

  it("deb packageName 按 flavor 拆分", () => {
    const identity = resolveDesktopProductIdentity();
    expect(desktopBuilderConfig.deb?.packageName).toBe(identity.linuxPackageName);
  });
});
