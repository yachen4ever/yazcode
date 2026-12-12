import { setOfficialServiceSwitches } from "@zcode/shared";

// 上游 V4 测试假设官方平台功能可用（登录、Built-in 远端刷新、插件市场等）。
// yazcode 审计版默认全部关闭；测试进程显式打开，产品默认值不受影响。
setOfficialServiceSwitches({
  account: true,
  feedback: true,
  codingPlan: true,
  officialMcp: true,
  offPeak: true,
  marketplace: true,
  clientConfig: true,
});
