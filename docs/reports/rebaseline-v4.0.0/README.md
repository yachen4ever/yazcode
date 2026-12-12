# 上游 v4.0.0 重基线——机械阶段清单（WIP，勿合并）

结果树 = 上游 zai-org/ZCode v4.0.0（a4b444514）− 排除项 + 本仓 delta（已撤销 4 个退役提交：fa-IR 语言包、RTL 支持、RTL follow-ups、AstrBot 桥接）。
完整数据见同目录 inventory.json。

| 类别                                                   | 数量              | 要做什么                                 |
| ------------------------------------------------------ | ----------------- | ---------------------------------------- |
| residual（带冲突标记）                                 | 206 文件 / 579 块 | 逐块裁决                                 |
| autoMerged（三方合并自动干净）                         | 188 文件          | 抽查，重点看 OV / 探针 / Provider 挂接点 |
| keepOurs（上游自基线未改，保留本仓版）                 | 137 文件          | 无需动，过门禁时再看                     |
| upstreamRemoved_withLocalDelta（上游已删、本仓有改动） | 17 文件           | 逐个裁决：移植到新位置或随上游删         |
| ourAdditions（本仓独有文件）                           | 642 文件          | 其中被上游原生实现取代的要删             |
| removedByPolicy（已排除）                              | 2873 路径         | 复核排除规则，尤其是遥测路径级初筛       |

生成物（锁文件、许可台账）不合并，重生成：pnpm-lock.yaml、THIRD-PARTY-NOTICES.md、third-party/inventory.json、third-party/npm-overrides.json、third-party/upstream/\*、LICENSE、LICENSE-APACHE、NOTICE.md、NOTICE.zh-CN.md、.architecture-baseline.json。
