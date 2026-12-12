import type { MemoryProvider } from "@zcode/shared";

/**
 * 首次启用 OpenViking 的展示态判定（issue #70）。
 *
 * 档位是持久事实：从 disable/local 选到 openviking 时只把表单显示出来，
 * 不写 setting；只有「保存并启用」成功后由激活回调落档位。
 */
export function resolveDisplayedMemoryProvider(
  persisted: MemoryProvider,
  pending: MemoryProvider | null,
): MemoryProvider {
  return pending ?? persisted;
}

export function shouldDeferMemoryProviderPersistence(
  persisted: MemoryProvider,
  next: MemoryProvider,
): boolean {
  return next === "openviking" && persisted !== "openviking";
}
