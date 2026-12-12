import { useCallback, useEffect, useMemo, useRef, useState } from "react";
<<<<<<< ours
import {
  type IMemoryService,
  type OpenVikingVerifyResult,
  type ProjectMemoryWorkspaceSummary,
} from "@zcode/services";
import {
  TID_SETTINGS_MEMORY_SWITCH,
  type MemoryProvider,
  type OpenVikingConnection,
} from "@zcode/shared";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
||||||| base
import { type IMemoryService, type ProjectMemoryWorkspaceSummary } from "@zcode/services";
import { TID_SETTINGS_MEMORY_SWITCH } from "@zcode/shared/test-ids";
import { runUserAction, runUserActionAsync } from "@/lib/userActionTelemetry.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
=======
import type {
  IMemoryService,
  IServiceAccessor,
  ProjectMemoryWorkspaceSummary,
} from "@zcode/services";
import { Alert, AlertDescription } from "@/components/ui/alert.js";
import { Button } from "@/components/ui/button.js";
import { ServiceProvider } from "@/hooks/useServices.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useSettings, updateSettingsAndRefreshSnapshot } from "@/hooks/useSettingService.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { runUserAction, runUserActionAsync } from "@/lib/userActionTelemetry.js";
import { logger } from "@/logger.js";
import {
  SettingsScopeBlockedNotice,
  resolveSettingsScopeBlock,
  useSettingsScope,
  type SettingsScopeDevice,
} from "@/settings-scope/index.js";
import { PluginScopeMenu } from "@/settings/PluginScopeMenu.js";

import { TID_SETTINGS_MEMORY_SWITCH } from "@zcode/shared/test-ids";
import { Switch } from "@/components/ui/switch.js";
>>>>>>> upstream
import {
  resolveDisplayedMemoryProvider,
  shouldDeferMemoryProviderPersistence,
} from "@/settings/memoryProviderSelection.js";
import {
  MemorySettingsViewer,
  type MemoryViewerLoadingState,
} from "@/settings/MemorySettingsViewer.js";
import { resolveOpenVikingFeedbackKind } from "@/settings/openVikingActivationFeedback.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";

interface MemorySettingsPageProps {
  workspacePath?: string | null;
  workspaceIdentity?: string | null;
  isDesktop: boolean;
  workspaceDisplayNames: readonly string[];
}

const LOCAL_MEMORY_DEVICE = { kind: "local" } as const;

export function MemorySettingsPage(props: MemorySettingsPageProps) {
  const services = useBaseWorkspaceServices();
  // 手机保留当前 Host 的入口，不挂载桌面设备目录或申请 source-settings attachment。
  if (props.isDesktop) return <DesktopMemorySettingsPage {...props} />;
  return (
    <ServiceProvider services={services}>
      <MemoryDeviceSettings
        services={services}
        device={LOCAL_MEMORY_DEVICE}
        isDesktop={false}
        workspaceDisplayNames={props.workspaceDisplayNames}
      />
    </ServiceProvider>
  );
}

/** 设备选择与其他配置页同源；开关属于设备，不提供项目级选项。 */
function DesktopMemorySettingsPage({
  workspacePath,
  workspaceIdentity,
  isDesktop,
  workspaceDisplayNames,
}: MemorySettingsPageProps) {
  const scope = useSettingsScope({ workspacePath, workspaceIdentity });
  const groups = useMemo(
    () =>
      scope.groups
        .map((group) => ({
          ...group,
          options: group.options.filter((option) => option.kind === "user"),
        }))
        .filter((group) => group.options.length > 0),
    [scope.groups],
  );
  const blocked = resolveSettingsScopeBlock(scope, true);
  const user = scope.user.status === "ready" ? scope.user : null;

  return (
    <div className="space-y-6">
      {isDesktop ? (
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <PluginScopeMenu
            groups={groups}
            selectedScopeKey={scope.selectedScopeKey}
            selectedDevice={scope.device}
            triggerTestId="settings-memory-device-trigger"
            onScopeKeyChange={scope.setSelectedScopeKey}
          />
        </div>
      ) : null}
      {blocked ? (
        <SettingsScopeBlockedNotice state={blocked} device={scope.device} />
      ) : user ? (
        // 切换设备时卸载旧投影，防止旧开关、保存错误和 catalog 短暂显示在新设备下。
        <ServiceProvider services={user.unscopedServices} key={scope.selectedScopeKey}>
          <MemoryDeviceSettings
            services={user.unscopedServices}
            device={scope.device}
            isDesktop={isDesktop}
            workspaceDisplayNames={workspaceDisplayNames}
          />
        </ServiceProvider>
      ) : null}
    </div>
  );
}

function MemoryDeviceSettings({
  services,
  device,
  isDesktop,
  workspaceDisplayNames,
}: {
  services: IServiceAccessor;
  device: SettingsScopeDevice;
  isDesktop: boolean;
  workspaceDisplayNames: readonly string[];
}) {
  const { intl } = useZCodeIntl();
  const { settings, loading, error, refresh } = useSettings({ services });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const isLocal = device.kind === "local";
  const onMemoryEnabledChange = useCallback(
    async (enabled: boolean) => {
      setSaving(true);
      setSaveError(null);
      try {
        await runUserActionAsync({
          input: { featureId: "settings.memory", action: "toggle_memory", trigger: "switch" },
          operation: async () => {
            // 原先开关固定写 base Host，远端因此无效。整次写入绑定所选设备，不同步本机设置。
            await updateSettingsAndRefreshSnapshot({
              settingService: services.settingService,
              patch: { memoryEnabled: enabled },
            });
            if (isLocal) {
              await services.onboardingRecordService
                ?.updateRecordPreferences({ memoryEnabled: enabled })
                .catch((cause: unknown) =>
                  logger.warn("[memory-settings] 回写引导记录失败", cause),
                );
            }
          },
          completed: {
            resultSource: "shared_settings",
            stateAfter: enabled ? "enabled" : "disabled",
          },
          failureStage: "settings_commit",
        });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setSaveError(message);
        logger.warn("[memory-settings] 保存设备记忆开关失败", { device, error: message });
      } finally {
        setSaving(false);
      }
    },
    [device, isLocal, services],
  );
  const readError = error instanceof Error ? error.message : error ? String(error) : null;

  return (
    <div className="space-y-6">
      {readError || saveError ? (
        <Alert data-testid="settings-memory-error">
          <AlertDescription>{readError || saveError}</AlertDescription>
          {readError ? (
            <Button variant="outline" onClick={() => void refresh()}>
              {intl.formatMessage({ id: "common.retry" })}
            </Button>
          ) : null}
        </Alert>
      ) : null}
      {!settings && !readError ? (
        <SettingsScopeBlockedNotice state="connecting" device={device} />
      ) : settings ? (
        <MemorySettingsSection
          memoryEnabled={settings.memoryEnabled === true}
          memoryService={services.memoryService}
          onMemoryEnabledChange={onMemoryEnabledChange}
          disabled={loading || saving || Boolean(readError)}
          projectMemoryViewerAvailable={isDesktop && isLocal}
          remoteDevice={!isLocal}
          workspaceDisplayNames={workspaceDisplayNames}
        />
      ) : null}
    </div>
  );
}

type MemoryCatalogService = Pick<IMemoryService, "listProjectMemories">;

function normalizeWorkspaceDisplayName(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "project";
}

function buildWorkspaceDisplayNameMap(names: readonly string[]): ReadonlyMap<string, string> {
  const matches = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const candidate of names) {
    const displayName = candidate.trim();
    const slug = normalizeWorkspaceDisplayName(displayName);
    if (!displayName || !slug || ambiguous.has(slug)) continue;
    const existing = matches.get(slug);
    if (existing && existing !== displayName) {
      matches.delete(slug);
      ambiguous.add(slug);
      continue;
    }
    matches.set(slug, displayName);
  }
  return matches;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function MemorySettingsSection({
  memoryProvider,
  openvikingConnection,
  memoryService,
<<<<<<< ours
  onMemoryProviderChange,
  onVerifyConnection,
  onActivate,
  onUninstall,
||||||| base
  onMemoryEnabledChange,
=======
  onMemoryEnabledChange,
  disabled = false,
>>>>>>> upstream
  projectMemoryViewerAvailable,
  remoteDevice = false,
  workspaceDisplayNames = [],
}: {
  memoryProvider: MemoryProvider;
  openvikingConnection?: OpenVikingConnection;
  memoryService: MemoryCatalogService;
<<<<<<< ours
  onMemoryProviderChange: (provider: MemoryProvider) => Promise<void>;
  onVerifyConnection: (params: { url: string; userKey: string }) => Promise<OpenVikingVerifyResult>;
  onActivate: (params: { url: string; userKey: string }) => Promise<void>;
  onUninstall: () => Promise<void>;
||||||| base
  onMemoryEnabledChange: (enabled: boolean) => Promise<void>;
=======
  onMemoryEnabledChange: (enabled: boolean) => Promise<void>;
  disabled?: boolean;
>>>>>>> upstream
  projectMemoryViewerAvailable: boolean;
  remoteDevice?: boolean;
  workspaceDisplayNames?: readonly string[];
}) {
  const { intl } = useZCodeIntl();
  const catalogRequestIdRef = useRef(0);
  const [catalogState, setCatalogState] = useState<MemoryViewerLoadingState>("idle");
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<ProjectMemoryWorkspaceSummary[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);

  const refreshCatalog = useCallback(async (): Promise<ProjectMemoryWorkspaceSummary[] | null> => {
    const requestId = catalogRequestIdRef.current + 1;
    catalogRequestIdRef.current = requestId;
    setCatalogState("loading");
    setCatalogError(null);
    try {
      const result = await memoryService.listProjectMemories();
      if (catalogRequestIdRef.current !== requestId) {
        return null;
      }
      setWorkspaces(result);
      setCatalogState("ready");
      return result;
    } catch (error) {
      if (catalogRequestIdRef.current !== requestId) {
        return null;
      }
      setWorkspaces([]);
      setSelectedWorkspaceId(null);
      setCatalogError(getErrorMessage(error));
      setCatalogState("error");
      return null;
    }
  }, [memoryService]);

  useEffect(() => {
    if (memoryProvider === "local" && projectMemoryViewerAvailable) {
      void refreshCatalog();
      return;
    }

    catalogRequestIdRef.current += 1;
    setCatalogState("idle");
    setCatalogError(null);
    setWorkspaces([]);
    setSelectedWorkspaceId(null);
  }, [memoryProvider, projectMemoryViewerAvailable, refreshCatalog]);

  const displayWorkspaces = useMemo(() => {
    const displayNameBySlug = buildWorkspaceDisplayNameMap(workspaceDisplayNames);
    const orderBySlug = new Map<string, number>();
    for (const [index, name] of workspaceDisplayNames.entries()) {
      const slug = normalizeWorkspaceDisplayName(name);
      if (!orderBySlug.has(slug)) orderBySlug.set(slug, index);
    }
    return workspaces
      .map((workspace, catalogIndex) => {
        const slug = normalizeWorkspaceDisplayName(workspace.label);
        return {
          catalogIndex,
          order: orderBySlug.get(slug) ?? Number.POSITIVE_INFINITY,
          workspace: {
            ...workspace,
            label: displayNameBySlug.get(slug) ?? workspace.label,
          },
        };
      })
      .sort((left, right) => left.order - right.order || left.catalogIndex - right.catalogIndex)
      .map(({ workspace }) => workspace);
  }, [workspaceDisplayNames, workspaces]);
  const selectedWorkspace = useMemo(
    () => displayWorkspaces.find((workspace) => workspace.id === selectedWorkspaceId),
    [displayWorkspaces, selectedWorkspaceId],
  );

  useEffect(() => {
    const firstWorkspace = displayWorkspaces[0];
    if (!firstWorkspace) {
      setSelectedWorkspaceId(null);
      return;
    }
    if (
      !selectedWorkspaceId ||
      !displayWorkspaces.some((workspace) => workspace.id === selectedWorkspaceId)
    ) {
      setSelectedWorkspaceId(firstWorkspace.id);
    }
  }, [displayWorkspaces, selectedWorkspaceId]);

  const handleRefresh = useCallback(async () => {
    await refreshCatalog();
  }, [refreshCatalog]);

  // OpenViking 表单：地址与 user key 由用户现场填写，校验通过才允许启用。
  // 记忆提供方是三态无兜底的，错误的连接配置必须在保存前拦住，不能留到开会话才炸。
  const [ovUrl, setOvUrl] = useState(openvikingConnection?.url ?? "");
  const [ovUserKey, setOvUserKey] = useState(openvikingConnection?.userKey ?? "");
  const [ovChecking, setOvChecking] = useState(false);
  const [ovVerified, setOvVerified] = useState(false);
  const [ovError, setOvError] = useState<string | null>(null);
  const [ovVersion, setOvVersion] = useState<string | null>(null);
  // install 只写配置，hooks 在 agent 进程创建时快照；成功后必须提示重启，
  // 不能被随后的「连接已校验」状态覆盖（issue #64）。
  const [ovActivated, setOvActivated] = useState(false);
  // #70：从 disable/local 选 OpenViking 时先进入展示态，表单立即出现；
  // 档位只在「保存并启用」成功后由激活回调落盘，不用空连接触发校验。
  const [pendingProvider, setPendingProvider] = useState<MemoryProvider | null>(null);
  const displayedProvider = resolveDisplayedMemoryProvider(memoryProvider, pendingProvider);

  // 持久档位被外部改变（激活成功、设置同步、其他入口）时清掉展示态。
  useEffect(() => {
    setPendingProvider(null);
  }, [memoryProvider]);

  // 已保存的连接发生变化时（例如从设置文件载入）重新同步表单初值。
  useEffect(() => {
    setOvUrl(openvikingConnection?.url ?? "");
    setOvUserKey(openvikingConnection?.userKey ?? "");
  }, [openvikingConnection?.url, openvikingConnection?.userKey]);

  const resetCheck = useCallback(() => {
    setOvVerified(false);
    setOvVersion(null);
    setOvError(null);
  }, []);

  const handleVerify = useCallback(async () => {
    resetCheck();
    setOvChecking(true);
    try {
      const result = await onVerifyConnection({ url: ovUrl.trim(), userKey: ovUserKey.trim() });
      if (result.ok) {
        setOvVerified(true);
        setOvVersion(result.version ?? null);
      } else {
        setOvError(result.message ?? "连接校验未通过。");
      }
    } catch (error) {
      setOvError(getErrorMessage(error));
    } finally {
      setOvChecking(false);
    }
  }, [onVerifyConnection, ovUrl, ovUserKey, resetCheck]);

  const handleActivate = useCallback(async () => {
    setOvError(null);
    setOvChecking(true);
    setOvActivated(false);
    try {
      await onActivate({ url: ovUrl.trim(), userKey: ovUserKey.trim() });
      setOvVerified(true);
      setOvActivated(true);
    } catch (error) {
      setOvError(getErrorMessage(error));
    } finally {
      setOvChecking(false);
    }
  }, [onActivate, ovUrl, ovUserKey]);

  const handleUninstall = useCallback(async () => {
    setOvError(null);
    setOvChecking(true);
    try {
      await onUninstall();
      setOvVerified(false);
      setOvVersion(null);
      setOvActivated(false);
    } catch (error) {
      setOvError(getErrorMessage(error));
    } finally {
      setOvChecking(false);
    }
  }, [onUninstall]);

  const handleProviderChange = useCallback(
    (next: MemoryProvider) => {
      // #70：从非 openviking 档位选择 OpenViking 只进入展示态；档位由「保存并启用」落盘。
      if (shouldDeferMemoryProviderPersistence(memoryProvider, next)) {
        setPendingProvider("openviking");
        setOvError(null);
        return;
      }
      setPendingProvider(null);
      void onMemoryProviderChange(next);
    },
    [memoryProvider, onMemoryProviderChange],
  );

  const ovFeedbackKind = resolveOpenVikingFeedbackKind({
    error: ovError,
    activated: ovActivated,
    verified: ovVerified,
  });
  const ovStatusDescription =
    ovFeedbackKind === "error"
      ? (ovError ?? "")
      : ovFeedbackKind === "restart-required"
        ? intl.formatMessage({ id: "settings.memory.ov.restartHint" })
        : ovFeedbackKind === "verified"
          ? intl.formatMessage({ id: "settings.memory.ov.verified" }, { version: ovVersion ?? "-" })
          : intl.formatMessage({ id: "settings.memory.ov.notVerified" });

  return (
    <div className="space-y-6">
      <SettingsGroupCard>
        <SettingsRow
          searchId="settings.memory.workspaceMemory"
          label={intl.formatMessage({
            id: "settings.memory.provider",
          })}
          description={intl.formatMessage({
            id: "settings.memory.providerDescription",
          })}
          control={
<<<<<<< ours
            <Select
              value={displayedProvider}
              onValueChange={(value) => {
                handleProviderChange(value as MemoryProvider);
||||||| base
            <Switch
              aria-label={intl.formatMessage({
                id: "settings.memory.workspaceMemory",
              })}
              checked={memoryEnabled}
              data-testid={TID_SETTINGS_MEMORY_SWITCH}
              onCheckedChange={(checked) => {
                void onMemoryEnabledChange(checked);
=======
            <Switch
              aria-label={intl.formatMessage({
                id: "settings.memory.workspaceMemory",
              })}
              checked={memoryEnabled}
              disabled={disabled}
              data-testid={TID_SETTINGS_MEMORY_SWITCH}
              onCheckedChange={(checked) => {
                void onMemoryEnabledChange(checked);
>>>>>>> upstream
              }}
            >
              <SelectTrigger
                aria-label={intl.formatMessage({ id: "settings.memory.provider" })}
                data-testid={TID_SETTINGS_MEMORY_SWITCH}
                className="w-56"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="disable">
                  {intl.formatMessage({ id: "settings.memory.provider.disable" })}
                </SelectItem>
                <SelectItem value="local">
                  {intl.formatMessage({ id: "settings.memory.provider.local" })}
                </SelectItem>
                <SelectItem value="openviking">
                  {intl.formatMessage({ id: "settings.memory.provider.openviking" })}
                </SelectItem>
              </SelectContent>
            </Select>
          }
        />
      </SettingsGroupCard>

      {displayedProvider === "openviking" ? (
        <SettingsGroupCard>
          <SettingsRow
            label={intl.formatMessage({ id: "settings.memory.ov.url" })}
            description={intl.formatMessage({ id: "settings.memory.ov.urlDescription" })}
            control={
              <Input
                aria-label={intl.formatMessage({ id: "settings.memory.ov.url" })}
                value={ovUrl}
                placeholder="http://127.0.0.1:1933"
                className="w-72"
                onChange={(event) => {
                  setOvUrl(event.target.value);
                  setOvActivated(false);
                  resetCheck();
                }}
              />
            }
          />
          <SettingsRow
            label={intl.formatMessage({ id: "settings.memory.ov.userKey" })}
            description={intl.formatMessage({ id: "settings.memory.ov.userKeyDescription" })}
            control={
              <Input
                aria-label={intl.formatMessage({ id: "settings.memory.ov.userKey" })}
                type="password"
                value={ovUserKey}
                placeholder="user key"
                className="w-72"
                onChange={(event) => {
                  setOvUserKey(event.target.value);
                  setOvActivated(false);
                  resetCheck();
                }}
              />
            }
          />
          <SettingsRow
            label={intl.formatMessage({
              id: "settings.memory.ov.actions",
            })}
            description={ovStatusDescription}
            control={
              <div className="flex items-center gap-2">
                <Button variant="outline" disabled={ovChecking} onClick={() => void handleVerify()}>
                  {intl.formatMessage({ id: "settings.memory.ov.test" })}
                </Button>
                <Button disabled={ovChecking || !ovVerified} onClick={() => void handleActivate()}>
                  {intl.formatMessage({ id: "settings.memory.ov.activate" })}
                </Button>
                <Button
                  variant="ghost"
                  disabled={ovChecking}
                  onClick={() => void handleUninstall()}
                >
                  {intl.formatMessage({ id: "settings.memory.ov.uninstall" })}
                </Button>
              </div>
            }
          />
        </SettingsGroupCard>
      ) : null}

      {!projectMemoryViewerAvailable ? (
        <div
          data-testid={remoteDevice ? "settings-memory-remote-details" : undefined}
          className="rounded-xl border border-dashed border-border bg-transparent px-4 py-8 text-center text-ui-base text-foreground-subtle"
        >
          {intl.formatMessage({
            id: remoteDevice
              ? "settings.memory.viewer.remoteUnavailable"
              : "settings.memory.viewer.localOnly",
          })}
        </div>
      ) : displayedProvider !== "local" ? null : (
        <MemorySettingsViewer
          catalogError={catalogError}
          catalogState={catalogState}
          selectedWorkspace={selectedWorkspace}
          workspaces={displayWorkspaces}
          onRefresh={handleRefresh}
          onScopeKeyChange={(workspaceId) => setSelectedWorkspaceId(workspaceId)}
        />
      )}
    </div>
  );
}
