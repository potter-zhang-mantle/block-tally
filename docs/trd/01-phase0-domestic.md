# TRD-01 Phase 0 / 0.5：国内版落地方案

版本：v0.2 · 日期：2026-07-27
关联：[00-overview.md](00-overview.md) · [10-data-model.md](10-data-model.md) · [12-ai-pipeline.md](12-ai-pipeline.md)
修订：Phase 0 砍至「手动账本核心」；AI 一句话与 CSV 导入顺延至 Phase 0.5（产品仍属 PRD P0，不降级为 P1）。

---

## 0. 阶段切分

| 子阶段 | 工期 | 目标 | 范围 |
|---|---|---|---|
| **Phase 0** | 4–6 周 | 验证「3 秒记账 + 数据主权」能否形成基础留存 | 手动记账、分类、预算、报表、本地存储 + 全量导出、双 edition 脚手架、埋点 |
| **Phase 0.5** | +2–3 周 | 验证「AI 低摩擦」是否把留存拉到门槛以上 | AI 一句话记账、微信/支付宝 CSV 导入 + AI 分类 |

产品定义上 AI/CSV 仍是 PRD P0（没有就不成立的国内卖点）；此处只改**交付顺序**，避免 4–6 周内过载。

---

## 1. Phase 0 — 范围与验收

**范围**：3 秒手动记账、自定义分类、月度预算、收支报表、本地存储 + 全量导出、CN/Global 双 edition 构建走通（Global 暂无链上功能入口）、埋点。

**本阶段明确不做**：AI 一句话、CSV 导入、账号/同步、链上能力。

**验收指标与埋点定义**：

| 指标 | 门槛 | 埋点口径 |
|---|---|---|
| D30 留存 | ≥ 15% | 首次记账日为 D0；D30 当日有**记账或确认行为**即留存（非仅打开） |
| 记账时长 | 中位数 ≤ 5s | 记账页曝光 → 保存成功的间隔（手动路径） |
| 周活跃记账 | 观测 | 当周 ≥3 笔确认账目的用户数（北极星预热） |

**埋点与隐私**：仅事件名 + 匿名设备指纹 + 粗粒度参数（如金额档位，永不含金额原值/商户/备注）；设置页可一键关闭；实现用轻量自建事件表 + 批量上报到 sync 服务（Phase 0 不引入第三方 SDK，减少合规面）。Phase 0 无 AI 时，上报端点可先落本地队列，sync 服务最小可用后再冲洗。

## 2. App 骨架（Phase 0）

```
apps/mobile/
├── app/                      # expo-router 路由
│   ├── (tabs)/
│   │   ├── index.tsx         # 首页：本月概览 + 最近账目 + 快速记账入口
│   │   ├── stats.tsx         # 报表
│   │   └── settings.tsx      # 设置（导出/分类管理/关于；AI 开关位 Phase 0.5 再亮）
│   ├── add.tsx               # 记账页（modal，冷启动可直达）
│   └── txn/[id].tsx          # 账目详情/编辑
├── features/
│   ├── quick-add/            # 3秒记账（无 AI 输入条）
│   ├── ledger/
│   ├── report/
│   └── budget/
└── lib/                      # db 初始化、edition、theme、i18n 预留
```

- Phase 0.5 再加：`app/import/`、`features/import-csv/`、`quick-add` 顶部 AI 输入条。
- 状态：本地数据读写用 repository + TanStack Query 包装（缓存失效以表为粒度）；无全局 store。
- 图表：victory-native 或 react-native-svg 自绘（开工时以 bundle 体积定，倾向自绘——报表只需柱/环/折线三种）。

## 3. 三秒记账写路径

交互预算（从点击「+」起）：

```
t=0     打开记账 modal（预热：金额键盘直接聚焦）
t≤1s    输入金额（自定义数字键盘，无系统键盘弹起延迟）
t≤2.5s  选分类（宫格一屏 8–12 个，按近期 txn 分类频次动态排序，最常用在拇指区）
t≤3s    保存（默认今天/默认账户，两者可改但不阻塞主路径）
```

- 写路径：`quick-add → repository.createTxn()`（含 oplog 追加，单事务）→ Query 失效 → 首页即时可见。
- **Phase 0**：仅手动路径；不做 AI 输入条，避免半成品交互。
- 撤销条：保存后 3 秒内可撤销（软删除 + oplog delete op）。
- oplog：Phase 0 只保证「业务写与 oplog 同事务追加」；合并/checkpoint/推拉严格锁在 Phase 1（见 11 号）。

## 4. 预算与报表（packages/core 纯函数）

```ts
// 全部零 I/O，输入 txn 数组 + 参数，输出结构化结果；100% 单测覆盖目标
monthlySummary(txns, { month, baseCurrency }): { income, expense, net }
categoryBreakdown(txns, { month, kind }): Array<{ categoryId, total, ratio }>
budgetProgress(txns, budgets, { month, startDay }): Array<{ budgetId, spent, limit, ratio }>
trend(txns, { months: 6 }): Array<{ month, income, expense }>
```

- 记账月窗口由 `start_day`（发薪日）驱动，窗口计算函数独立可测（`periodWindow(startDay, date)`）。
- 报表页数据流：SQLite 聚合查询取窗口内 txn（只取报表需要的列）→ core 函数计算 → 图表渲染；万级账目下先不做物化，性能达标线：6 个月报表 < 300ms（中端安卓机）。

## 5. 导出（数据主权承诺）

- CSV：UTF-8 with BOM（Excel 直开不乱码），列含全部业务字段 + 分类名/账户名展开；首行注释 `# blocktally export v1`。
- JSON：`{"schema_version":1, "exported_at":…, "accounts":[…], "categories":[…], "transactions":[…], "budgets":[…]}`——结构即 10 号 schema 的展开，可无损回导。
- 出口：系统分享 sheet（存文件/AirDrop/发送）；导出永远免费、无水印、无行数限制。
- 回导（import from export）：Phase 0 仅支持 JSON 全量恢复到空账本（换机场景），合并式回导 Phase 1 随同步一并解决。

## 6. Phase 0 里程碑（按周）

| 周 | 交付 | 验证 |
|---|---|---|
| W1 | monorepo 脚手架、CI 骨架（lint/typecheck/单测）、db schema + migrations、core 金额与周期函数；验证 SQLCipher Expo plugin（不通则记 ADR 切备选） | packages 单测绿，覆盖率门槛生效 |
| W2 | 记账/列表/详情/分类管理 UI，repository + oplog 写路径 | Maestro 冒烟：记一笔→列表可见 |
| W3 | 报表 + 预算、导出 CSV/JSON | core 报表函数单测全绿；导出文件可被 Excel/回导打开 |
| W4 | 交互打磨（3 秒路径）、埋点、空状态文案 | 记账时长中位数 ≤5s（内测样本） |
| W5–W6 | 双 edition 构建走通（stub 替换 + 符号扫描）、内测包、埋点看板 | CN 产物扫描零命中；TestFlight / 海外内测分发 |

缓冲：W5–W6 若双 edition 提前完成，优先补首启引导与分类预设，**不提前塞 AI/CSV**。

---

## 7. Phase 0.5 — AI 与 CSV（+2–3 周）

实现全部遵循 [12-ai-pipeline.md](12-ai-pipeline.md)：一句话记账（§2，置信度分流/兜底链/系统键盘听写）、CSV 六段流水线（§3）、限额（§4）、脱敏（§6）。

本阶段特有事项：

- 无账号体系 → AI 限额以**匿名设备凭证**计（首启注册匿名 device token，服务端按 token 限额）；Phase 1 账号上线后合并至用户维度。内测期可先白名单放行，降低刷量风险。
- AI 输入条与手动键盘同屏共存（顶部文本框「说句话记账…」），不做两个模式切换。
- 导入格式监控：未识别格式指纹上报即触发告警，parser 新增走热修复发版。
- `merchant_category_map` 在确认页改类时回写；分类宫格排序可切到 map 频次优先。

**验收指标**：

| 指标 | 门槛 | 埋点口径 |
|---|---|---|
| AI 一句话占比 | ≥ 30%（观测） | `source ∈ {ai_text, ai_voice}` / 全部新增 txn（周窗口） |
| AI+导入合计占比 | ≥ 50% | `source ∈ {ai_text, ai_voice, csv_import}` / 全部新增 txn |
| 导入漏斗 | 完成率 ≥ 70% | 文件选择 → committed 的转化 |

**里程碑**：

| 周 | 交付 | 验证 |
|---|---|---|
| W1 | sync 最小 AI 代理 + 一句话记账（分流 + 兜底）、埋点 | 语料表回归 ≥90% 解析正确 |
| W2 | CSV 导入全流水线（微信/支付宝 parser + 确认页 + 撤销） | fixture 端到端断言；真实账单人工验证 |
| W3 | 限额与降级开关、内测复验留存/占比 | AI+导入合计占比达门槛或明确调方向 |

---

## 8. 阻塞级未决项（不虚构方案，需产品负责人拍板）

| # | 事项 | 影响 | 备注 |
|---|---|---|---|
| 1 | 国内 Android 分发渠道选型（各应用商店要求差异大） | 决定能否按期上线 | 需软件著作权证书（申请周期 1–2 月，**应立即启动**） |
| 2 | ICP 备案 / App 备案（工信部要求联网 App 备案） | 无备案无法上架主流商店 | 备案主体（个人 vs 公司）需先定 |
| 3 | 微信/支付宝支付接入时点（国内订阅收款） | 影响变现启动时间 | Phase 0 可全免费内测，不阻塞开发但阻塞商业化 |
| 4 | iOS 国内区上架的隐私合规审查（个人信息保护法清单） | 上架风险 | 埋点极简 + 本地优先架构是有利条件 |
