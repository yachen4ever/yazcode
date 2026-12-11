/**
 * 审计版：官方引导（欢迎页 + 职业调研问卷）已整体移除。
 * 这里保留原导出签名并固定返回“不需要引导”，调用方无需改动；
 * 依赖原实现（本地记录判定 / RPC 认领）的逻辑一并移除。
 */
export function useOnboardingTrigger(_options: {
  onboardingRecord: unknown;
  userId: string | null;
<<<<<<< ours
  hasStoredOccupation: boolean;
  update: (...args: never[]) => unknown;
||||||| base
  hasStoredOccupation: boolean;
  update: (patch: Partial<AppSettings>) => Promise<void>;
=======
  loadDeviceMid: () => string;
  update: (patch: Partial<AppSettings>) => Promise<void>;
>>>>>>> upstream
}): [boolean | null, () => void] {
<<<<<<< ours
  return [false, () => {}];
||||||| base
  const { onboardingRecord, userId, hasStoredOccupation, update } = options;
  // null 表示异步判定中（触发判定改为按本地记录）。
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);
  // 记录上一次判定时的 userId，回填只在身份实际变化后发生（见下方回填条件）。
  const lastSyncedUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    const fallback = () => !hasStoredOccupation;
    // 服务不可用（旧测试 double / 未注册的 host）时退回旧 settings 判定，行为不回退。
    if (!onboardingRecord) {
      setNeedsOnboarding(fallback());
      return;
    }
    // shouldOnboard 走 RPC，host 未带上 onboarding-record channel 时调用会挂起，
    // 之前判定期间渲染 null 会把整个主界面拦成永久黑屏。加超时兜底退回 settings 判定，
    // 保证任何情况下主界面最多等 3 秒。
    const timeout = setTimeout(() => {
      if (!cancelled) {
        logger.warn("[occupation-onboarding] shouldOnboard 超时，退回 settings 判定");
        setNeedsOnboarding(fallback());
      }
    }, 3000);
    // 登录认领先行：未登录时答的引导（null 条目）移交给当前登录用户，同一人不重复引导。
    // 必须 await 完成后再判定，否则 shouldOnboard 读到认领前的文件会误判需要引导。
    onboardingRecord
      .claimAnonymousRecord()
      .catch((cause: unknown) => {
        logger.warn("[occupation-onboarding] 认领匿名引导记录失败", { error: String(cause) });
      })
      .then(() => onboardingRecord.shouldOnboard())
      .then(
        (result) => {
          if (!cancelled) setNeedsOnboarding(result);
          // 换账号恢复该用户偏好：settings 不分用户，A 答完后 B 触发引导会把 settings 顶成
          // B 的答案；再切回 A 时按 record 最近作答回填。同步失败只留日志。
          // 仅"上次是非空的另一身份"时回填（A→B 直切、B→登出）。null→id 不回填：启动 OAuth
          // 恢复与运行中登录共用该序列且无法区分，宁可少回填——手动修改已由各入口回写
          // record（record=最新偏好），缺失回填只影响"apikey 态后登录旧账号"这类边缘场景。
          const previousUserId = lastSyncedUserIdRef.current;
          lastSyncedUserIdRef.current = userId;
          if (!cancelled && !result && previousUserId != null && previousUserId !== userId) {
            void onboardingRecord
              .syncSettingsFromRecord()
              .then((patch) => {
                if (cancelled || !patch) return;
                return update(patch);
              })
              .catch((cause: unknown) => {
                logger.warn("[occupation-onboarding] 按记录同步偏好失败", {
                  error: String(cause),
                });
              });
          }
        },
        (cause) => {
          logger.warn("[occupation-onboarding] shouldOnboard 检查失败", { error: String(cause) });
          if (!cancelled) setNeedsOnboarding(fallback());
        },
      )
      .finally(() => clearTimeout(timeout));
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
    // 不依赖 hasStoredOccupation（对应 settings?.onboardingOccupation）：保存成功会改写该字段，
    // 若记录写入失败会在当场重开引导；记录缺失导致的再次触发按约定留给下次启动。
  }, [onboardingRecord, userId]);
  return [needsOnboarding, () => setNeedsOnboarding(false)];
=======
  const { onboardingRecord, userId, loadDeviceMid, update } = options;
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);
  // 记录上一次判定时的 userId，回填只在身份实际变化后发生（见下方回填条件）。
  const lastSyncedUserIdRef = useRef<string | null | undefined>(undefined);
  // 状态镜像：超时回调读"是否已产生判定结果"，避免闭包捕获陈旧 state。
  const needsOnboardingRef = useRef<boolean | null>(null);
  needsOnboardingRef.current = needsOnboarding;
  // 放行预算（截止时刻）与判定轮次分离：userId/服务实例变化触发重跑时只使用剩余预算，
  // 不重新授予主界面阻塞时间；产生判定结果后预算结束，已有结果时后续轮次的超时兜底
  // 不再生效——不得把已放行的主界面或进行中的引导翻掉。
  const releaseDeadlineRef = useRef<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    // 服务不可用（旧测试 double / 未注册的 host）保守判不引导：老用户一定不弹，
    // 真新用户等装配修复后下次启动补弹或走设置页手动入口。
    if (!onboardingRecord) {
      setNeedsOnboarding(false);
      return;
    }
    // shouldOnboard 走 RPC，host 未带上 onboarding-record channel 时调用会挂起，
    // 判定期间渲染 null 会把疑似首跑用户的主界面拦成黑屏，因此保留 3 秒兜底放行。
    // 超时保守判"不引导"：超时只代表"结果未知"，不得据此打扰用户（真新用户的引导随
    // 真实结果到达补弹，主界面先行几秒，属可接受代价）。
    if (needsOnboardingRef.current === null) {
      releaseDeadlineRef.current ??= Date.now() + 3000;
    }
    const deadline = releaseDeadlineRef.current;
    const timeout =
      deadline === null
        ? null
        : setTimeout(
            () => {
              if (cancelled || needsOnboardingRef.current !== null) return;
              releaseDeadlineRef.current = null;
              logger.warn("[occupation-onboarding] shouldOnboard 超时，保守判定为不引导");
              setNeedsOnboarding(false);
            },
            Math.max(0, deadline - Date.now()),
          );
    // 登录认领先行：未登录时答的引导（null 条目）移交给当前登录用户，同一人不重复引导。
    // 必须 await 完成后再判定，否则 shouldOnboard 读到认领前的文件会误判需要引导。
    onboardingRecord
      .claimAnonymousRecord()
      .catch((cause: unknown) => {
        logger.warn("[occupation-onboarding] 认领匿名引导记录失败", { error: String(cause) });
      })
      .then(() => onboardingRecord.shouldOnboard(loadDeviceMid()))
      .then(
        (result) => {
          if (!cancelled) {
            releaseDeadlineRef.current = null;
            setNeedsOnboarding(result);
          }
          // 换账号恢复该用户偏好：settings 不分用户，A 答完后 B 触发引导会把 settings 顶成
          // B 的答案；再切回 A 时按 record 最近作答回填。同步失败只留日志。
          // 仅"上次是非空的另一身份"时回填（A→B 直切、B→登出）。null→id 不回填：启动 OAuth
          // 恢复与运行中登录共用该序列且无法区分，宁可少回填——手动修改已由各入口回写
          // record（record=最新偏好），缺失回填只影响"apikey 态后登录旧账号"这类边缘场景。
          const previousUserId = lastSyncedUserIdRef.current;
          lastSyncedUserIdRef.current = userId;
          if (!cancelled && !result && previousUserId != null && previousUserId !== userId) {
            void onboardingRecord
              .syncSettingsFromRecord()
              .then((patch) => {
                if (cancelled || !patch) return;
                return update(patch);
              })
              .catch((cause: unknown) => {
                logger.warn("[occupation-onboarding] 按记录同步偏好失败", {
                  error: String(cause),
                });
              });
          }
        },
        (cause) => {
          // 判定失败只代表"结果未知"，保守判不引导：旧实现退回 settings 判定
          // （!onboardingOccupation），没填过引导的老用户会被误弹——与"老用户一定
          // 不弹"冲突，且失败时 settings 快照可信度同样存疑。
          logger.warn("[occupation-onboarding] shouldOnboard 检查失败，保守判定为不引导", {
            error: String(cause),
          });
          if (!cancelled) {
            releaseDeadlineRef.current = null;
            setNeedsOnboarding(false);
          }
        },
      )
      .finally(() => {
        if (timeout !== null) clearTimeout(timeout);
      });
    return () => {
      cancelled = true;
      if (timeout !== null) clearTimeout(timeout);
    };
    // 重跑条件=判定上下文（服务实例 / 身份 / 设备 id）；重跑只刷新判定上下文，不重置
    // 放行预算（见 releaseDeadlineRef）。不依赖 settings：settings 不再参与资格判定
    // （spec §6），仅由调用方用于"存量用户不等判定直接进主界面"的 UI 放行。
  }, [onboardingRecord, userId, loadDeviceMid]);
  return [
    needsOnboarding,
    () => {
      // 用户完成引导保存成功即产生判定结果，结束放行预算，防止残留轮次的兜底翻转。
      releaseDeadlineRef.current = null;
      setNeedsOnboarding(false);
    },
  ];
>>>>>>> upstream
}
