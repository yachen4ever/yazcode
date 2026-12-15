import { createRoot } from "react-dom/client";
import { WorkspaceSidebarFooter } from "@/WorkspaceSidebarFooter.js";
import { ZCodeIntlProvider } from "@/i18n/IntlProvider.js";
import { TooltipProvider } from "@/components/ui/tooltip.js";
import "@/styles.css";

// 本仓无账号体系（#87）：footer 身份区已固定为 yazcode + 版本号，不再有 user/onLogout 或账号菜单。
// 对应手工验收用例已退役跳过，本 fixture 仅保留当前 footer 的最小渲染面。
const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
const locale = params.get("locale") === "en-US" ? "en-US" : "zh-CN";
document.documentElement.className = `theme-zai-${theme}`;
createRoot(document.getElementById("root")!).render(
  <ZCodeIntlProvider initialLocale={locale}>
    <TooltipProvider>
      <div className="flex h-screen w-64 max-w-full flex-col justify-end bg-sidebar">
        <WorkspaceSidebarFooter
          theme={theme}
          localeMenuValue={locale}
          onLocaleChange={() => {}}
          onThemeChange={() => {}}
          isDesktop={params.get("mobile") !== "1"}
        />
      </div>
    </TooltipProvider>
  </ZCodeIntlProvider>,
);
