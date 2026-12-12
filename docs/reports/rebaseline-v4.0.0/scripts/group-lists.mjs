// 按特性族切分本仓 delta 文件清单，供并行子代理分头核对。
// 用法：node group-lists.mjs <repo> <outdir>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [repo, outdir] = process.argv.slice(2);
const gdir = path.join(outdir, "groups");
fs.mkdirSync(gdir, { recursive: true });
const rows = JSON.parse(fs.readFileSync(path.join(outdir, "ours.json"), "utf8"));
const merge = new Map(
  JSON.parse(fs.readFileSync(path.join(outdir, "merge-provenance.json"), "utf8")).map((m) => [
    m.p,
    m.conflicts,
  ]),
);
const out = execFileSync(
  "git",
  [
    "-C",
    repo,
    "log",
    "--format=C\t%H\t%ad\t%an\t%s",
    "--date=short",
    "--name-only",
    "--no-renames",
    "--no-merges",
    "872ad960..main",
  ],
  { maxBuffer: 1 << 30 },
).toString();
const hist = new Map();
let cur = null;
for (const line of out.split("\n")) {
  if (line.startsWith("C\t")) {
    const [, h, d, a, s] = line.split("\t");
    cur = { h, d, a, s };
    continue;
  }
  if (!line || !cur) continue;
  if (!hist.has(line)) hist.set(line, []);
  const arr = hist.get(line);
  if (arr[arr.length - 1]?.h !== cur.h) arr.push(cur);
}
const UPS = [
  "3.14.0",
  "3.14.3",
  "3.15.1",
  "3.16.1",
  "3.16.2",
  "3.17.1",
  "3.17.2",
  "3.18.0",
  "3.18.1",
  "3.18.2",
  "4.0.0",
];
const line = (r) =>
  [
    r.p,
    r.cls,
    r.knear !== undefined ? UPS[r.knear] : "",
    r.dist ?? "",
    r.upChanged ? "upChanged" : "",
    merge.get(r.p) ?? "",
    r.boundarySame ? "untouched-since-ZCodium" : "",
    r.histLen,
    (hist.get(r.p) ?? [])
      .slice(0, 8)
      .map((c) => `${c.d} ${c.s.slice(0, 90)}`)
      .join(" || "),
  ].join("\t");

const GROUPS = {
  "G1-identity-brand-release": [
    /更名为 yazcode|数据根目录更名|环境变量改名|用户可见命名|zcodium-data-root|独立版本体系|yazcode|release|licenses|changelog|readme|README|notice|NOTICE|intranet|CDN|remote asset|版本注入|prebuilt|发行|出包/i,
    /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|mise\.toml|\.gitattributes|\.gitignore|\.oxfmtrc\.json|\.oxlintrc\.json|knip\.json|architecture-policy\.yaml|\.architecture-baseline\.json|AGENTS\.md|CONTEXT\.DESIGN\.md|DESIGN\.md|LICENSE.*|NOTICE.*|README.*|THIRD-PARTY-NOTICES\.md|CHANGELOG\.md|\.github\/.*|\.vscode\/.*|config\/.*|public\/.*|scripts\/(licenses|render-release-changelog|publish-remote-assets|build-|prebuilt-binary|intranetDefaults|load-endpoint-env|zcode-distribution|deterministic-tar|prepare-prebuilds|prepare-native|package-native|cua-driver-runtime-assets|generate-third-party|third-party-).*)$/,
  ],
  "G2-telemetry-official-services": [
    /telemetry|遥测|purchase|official|retire sharing|audit-brand|sharing|onboarding|auto-?update|manifestUpdate|plugin-store|marketplace|API-key-only/i,
    /^(packages[\\/]desktop[\\/]src[\\/].*(ele|Telemetry|telemetry|arms|Crash|crash|ttft|Ttft|Resource|processResource|Update|update|Onboarding|onboarding|login|Login|Purchase|purchase).*|packages[\\/]ui[\\/]src[\\/].*(ele|Telemetry|arms|telemetry|Onboarding|onboarding|Login|login|Purchase|purchase|CodingPlan|codingPlan|Share|share|Settings|settings).*|packages[\\/]shared[\\/]src[\\/].*(ele|Telemetry|telemetry|remoteUsage|sessionCreate|rendererActionTrace).*|packages[\\/]services[\\/]src[\\/].*(ele|telemetry|official|Official|share|Share|update|Update|pluginStore|PluginStore|onboard).*|packages[\\/]web[\\/]src[\\/]share[\\/].*)$/,
  ],
  "G3-provider-model": [
    /provider|套餐|拉平|flatten|TLS|自签证书|api\.headers|sessionId|insecure-tls|保护头|远端可用模型|a11y|x-opencode-session|runner-attribution|builtin-provider|codingPlan|model-provider/i,
    /^(config\/provider\/.*|packages\/.*model-provider.*|.*runner-attribution.*)$/,
  ],
  "G4-agent-runtime": [
    /openviking|memory\)|记忆|probe|探针|retry|重试|归一|additionalDirectories|gen-ui|visualize|presentation surface|视觉桥接|Codex hooks|白拿|subagent|session-mapper|bootstrap\)|adapters\)|core\)|skills\).*发现|runtime-config|hookCommands/i,
    /^(apps\/zcode-cli\/packages\/(bootstrap|adapters|core)\/.*(runtime-config|hook|openviking|probe|retry|budget|context\/index|skills\/index|subagents|bundled-plugins|vision|visual).*)$/,
  ],
  "G5-desktop-ui-features": [
    /多目录|projects\)|P3d|G1 协议|gen-ui|visualize|userscripts|用户脚本|browser\)|browser-use|cookies|toast|a11y|数据目录隔离|dev\E2E|desktopContextPrompt|presentation surface|autoUpdater|electron-updater|reportResidency|download|autosave|侧栏|对话动作|WorkspaceSidebar|ui\)/i,
    /^(packages[\\/]ui[\\/]src[\\/].*(UserScript|userscript|BrowserControl|browserControl|Toast|toast|ModelProvider|model-provider|WorkspaceSidebar|DirectoryBrowser|FileMention|GenUi|gen-ui|Visualization|PreviewPane|iab|Iab|IAB|MultiRoot|multiRoot|Draft|draft).*|packages[\\/]desktop[\\/]src[\\/].*(browserDataManager|BrowserDataManager|browserView|autoUpdater|desktopContextPrompt|singleFeatureRollout|devDataDir|presentationSurface|desktopSaveFile|desktopApplicationMenu|iab|Iab|MultiRoot|multiRoot).*|packages[\\/]desktop[\\/]scripts[\\/].*(dev-desktop-env|stage).*|docs[\\/]specs[\\/].*)$/,
  ],
  "G6-cua-plugins-office": [
    /cua\)|Computer Use|computer-use|office|办公|skills\)|plugin-store|plugins\)|agent-model-inherit|visual-judge|inherit|official-plugin|stage/i,
    /^(packages\/zcode-cua\/.*|apps\/zcode-cli\/packages\/zcode-cua-plugin\/.*|.*official-plugin.*|.*bundled-plugins.*|.*plugin-.*)$/,
  ],
  "G7-inherited-community": [
    /RTL|Persian|fa-IR|rtl|AstrBot|bots\)|Codex hooks|白拿|TOFU|ssh|remote\)|Computer Use|cua\)/i,
    /^(packages[\\/]ui[\\/]src[\\/]i18n[\\/].*(fa|Fa|rtl|RTL).*|.*[\\/]fa-IR?\\..*|packages[\\/]services[\\/]src[\\/]bots[\\/].*|packages[\\/]server[\\/]src[\\/]remote[\\/].*|.*[\\/](rtl|Rtl|RTL)[^\\/]*.*)$/,
  ],
  "G8-engineering-gates": [
    /gate\)|verify:pre-push|build\)|构建|ci:|CI|typecheck|oxfmt|fmt\)|sqlite|schema|crlf|host-env|architecture|knip|dep-refs|barrel|residue|closure|vendor|freshness|workspace|tsup|tsx|lint/i,
    /^(scripts\/.*|\.github\/.*|.*tsup\.config\.ts|.*tsconfig.*|.*vitest\.config.*|.*\.test\..*)$/,
  ],
};
for (const [n, v] of Object.entries(GROUPS))
  console.error("GRP", n, Array.isArray(v), v.length, typeof v[0], typeof v[1]);
const delta = rows.filter(
  (r) =>
    r.cls === "LOCAL_DELTA" ||
    r.cls === "OURS_ONLY_NEVER_UPSTREAM" ||
    r.cls === "UPSTREAM_BLOB_REMOVED_UPSTREAM",
);
const summary = [];
for (const [name, [re, pathRe]] of Object.entries(GROUPS)) {
  const hit = delta.filter(
    (r) => pathRe.test(r.p) || (hist.get(r.p) ?? []).some((c) => re.test(c.s)),
  );
  hit.sort((a, b) => a.p.localeCompare(b.p));
  fs.writeFileSync(
    path.join(gdir, `${name}.tsv`),
    "path\tcls\tnearestUpstream\tlocalDeltaLines\tupChangedSinceBase\tconflictHunks\tboundary\tourCommits\tcommitSubjects\n" +
      hit.map(line).join("\n") +
      "\n",
  );
  summary.push(
    `${hit.length}\t${name}\t(conflict files ${hit.filter((r) => (merge.get(r.p) ?? 0) > 0).length}, LOCAL_DELTA ${hit.filter((r) => r.cls === "LOCAL_DELTA").length}, OURS_ONLY ${hit.filter((r) => r.cls === "OURS_ONLY_NEVER_UPSTREAM").length})`,
  );
}
console.log(summary.join("\n"));
console.log(`delta total ${delta.length}`);
