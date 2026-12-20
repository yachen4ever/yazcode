# Spec：助手指令兼容解析与本地预览 URL 边界

> **来源**：zai-org/ZCode v4.2.0（`82a618d4`）与 ZCodium 审计同步（`5e9a67a` / `94e9da1`，ZCodium #146）。
> 本仓只带入本地解析与 URL 边界修复，不引入遥测或无关协议改动。

## 背景

模型偶尔把 `::name{}` 输出成单/三冒号，或给参数值套中文弯引号 `“…”` / `‘…’`。
严格解析下这些 directive 无法识别，协议原文直接漏到正文；未闭合的弯引号还会跨行
吞掉下一条 directive 或流式正文。另外，localhost 预览 URL 提取原本没有主机名边界
（`http://localhost.example.com/x` 被误判为本机地址），路径字符也只排除少量半角/CJK
标点，中文括号或全角标点会被吞进卡片标题与打开地址。

## 行为规则

1. **opt-in 兼容语法**：`MODEL_TOLERANT_DIRECTIVE_SYNTAX` 仅对已登记的
   `MODEL_TOLERANT_DIRECTIVE_NAMES`（当前为 `code-comment`、`zcode-file-citation`）生效，
   允许单冒号、三冒号与中文弯引号；新 directive 默认仍要求严格双冒号。
   四个及以上连续冒号不得从中间截成合法前缀。
2. **弯引号跨行 fail-closed**：弯引号（`“`/`‘`）值遇到换行即判定未闭合，不得吞掉后续
   正文或下一条 directive；流式投影在同样情况下不得把后续正文当作参数前缀隐藏。
   ASCII 引号行为保持不变。
3. **统一流式前置隐藏**：两类 directive 的抽取与流式投影共用
   `MODEL_TOLERANT_DIRECTIVE_NAMES` 与 `MODEL_TOLERANT_DIRECTIVE_PREFIX_OPTIONS`；
   单冒号前缀至少到 `:zcode`（长度 6）才暂存，避免 `10:30`、`10:code` 等普通正文被误隐藏。
4. **早退优化保留**：`extractAssistantCodeComments` 在没有任何候选 directive 时直接返回，
   不扫描 Markdown 代码区；接入兼容语法后仍不得退化为全量扫描。
5. **localhost 预览 URL 边界**：主机名必须是 `localhost` 或 `127.0.0.1`，后面不能紧跟
   `\w`、`-` 或 `.<字母数字>`（如 `localhost.example.com`、`127.0.0.1.evil.test` 不识别）。
   URL 路径排除通用标点 U+2000–U+206F、CJK 标点 U+3000–U+303F、全角字符
   U+FF00–U+FFEF，同时保留中文路径内容（如 `/报告.html`）。

## 状态与接口

均为纯函数，无状态所有者：

- `packages/ui/src/lib/assistantDirectiveParser.ts`：`MODEL_TOLERANT_DIRECTIVE_SYNTAX`、
  `MODEL_TOLERANT_DIRECTIVE_NAMES`、`MODEL_TOLERANT_DIRECTIVE_PREFIX_OPTIONS`、
  `CODE_COMMENT_DIRECTIVE_NAME`、`ZCODE_FILE_CITATION_DIRECTIVE_NAME`。
- `packages/ui/src/lib/zcodeFileCitation.ts`、`packages/ui/src/lib/assistantCodeComment.ts`：
  directive 抽取与流式投影。
- `packages/ui/src/lib/assistantPreviewCards.ts`：localhost URL 提取与卡片 URL 识别。

## 验收场景

1. `zcode-file-citation` / `code-comment` 的单冒号、三冒号、中文弯引号写法均能解析；
   四冒号及未登记 directive 不匹配。
2. 未闭合弯引号跨行时，后续合法 directive 仍被解析，流式可见文本保留后续正文。
3. 普通正文 `10:30`、`10:code` 不被当作前缀隐藏；`:code-comm`、`:::zcode-file-cit`
   等真实前缀在流式尾部被暂存。
4. `http://localhost:3000/x`、`http://127.0.0.1:8000/admin` 正常识别；
   `http://localhost.example.com/x`、`http://127.0.0.1.evil.test/y` 不出卡；
   中文/全角标点不进入 URL，中文路径内容保留。
