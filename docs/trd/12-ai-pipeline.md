# TRD-12 AI 管道：一句话记账、CSV 导入、成本与合规

版本：v0.1 · 日期：2026-07-27
关联：[10-data-model.md](10-data-model.md) · [14-security-threat-model.md](14-security-threat-model.md) §4 · [ADR-007](adr/ADR-007-llm-provider.md)
上线阶段：Phase 0.5（国内版核心卖点；Phase 0 先交付手动账本，见 01 号）

---

## 1. 调用路径与供应商抽象

**决策：一律经 apps/sync 服务端代理（`/api/ai/*`），端上不直连 LLM。**
理由：API key 不进客户端；免费层限额在服务端强制执行；换供应商零发版。被否：端上直连（key 泄露 + 限额形同虚设）。AI 是可选增强，离线时手动记账完整可用，不违背本地优先。

```ts
// packages/ai — 端与服务端共享的接口与 schema（zod 单一事实源）
interface LLMProvider {
  parseUtterance(input: UtteranceRequest): Promise<ParsedTxn>;
  classifyMerchants(rows: MerchantRow[]): Promise<ClassifiedRow[]>;
}
```

- 供应商路由（服务端注入，ADR-007）：CN → 通义千问轻量档（主）/ DeepSeek（备，健康检查自动切换）；Global → 海外供应商（开工时按价格/JSON 稳定性评测锁定）。
- prompt 与输出 schema 跨供应商共用；供应商差异（JSON mode 参数等）封装在各 Provider 实现内。
- 代理侧日志：只记 token 用量、延迟、供应商、结果状态；**不落盘 prompt 与补全正文**。

## 2. 一句话记账（文字/语音）

### 2.1 输出 schema（zod，服务端校验后原样返回端上再校验一次）

```ts
const ParsedTxn = z.object({
  amount_minor: z.number().int().positive(),
  currency: z.string().length(3),
  kind: z.enum(['expense', 'income']),
  category_slug: z.string(),          // 必须 ∈ 请求附带的用户分类 slug 白名单
  occurred_at: z.string().datetime(), // 绝对时间，端上二次校验
  merchant: z.string().optional(),
  note: z.string().optional(),
  account_hint: z.string().optional(),// 匹配用户账户名，失败则默认账户
  confidence: z.number().min(0).max(1),
});
```

- **防幻觉分类**：请求携带用户当前分类 slug 白名单（含隐藏态标记），LLM 只允许从白名单选择；越界输出 = 校验失败走兜底。
- 相对日期（「昨天」「上周五」）：prompt 注入设备本地时间与时区 → LLM 返回绝对时间 → 端上校验：未来时间或 >1 年前 → 降级到确认卡。

### 2.2 置信度分流

| confidence | 行为 |
|---|---|
| ≥ 0.9 | 直接入账（`status='confirmed'`，`source='ai_text'`），首页顶部 3 秒撤销条 |
| 0.6 – 0.9 | 预填确认卡（金额/分类/日期可改），一键确认 |
| < 0.6 或校验失败 | 打开手动表单，带入已解析字段 |

### 2.3 兜底链

```
LLM（超时 2.5s）失败
  → 本地正则/词典解析（金额抽取 + 分类关键词命中 → 走确认卡）
    → 全失败 → 手动表单（输入原文进 note）
```

- 本地兜底解析器在 `packages/ai/local-parser.ts`，纯函数可测；金额正则覆盖「23块5 / ¥23.5 / 23.5元」等中文口语形态。
- **语音输入（Phase 0.5 决策）**：用系统键盘听写（iOS/Android 原生），零 SDK 成本、零录音权限审核面；内置 ASR 列为 Phase 1.5 决策点（与豆包/火山协同评估）。

## 3. CSV 账单导入（六段流水线）

```
① 文件接入 → ② 编码/格式识别 → ③ 行解析 → ④ 三级分类 → ⑤ 指纹去重 → ⑥ 批量确认入库
```

1. **文件接入**：系统文件选择器/分享进入；微信账单为加密 zip——内置图文引导（微信导出流程 + 解压密码提示）；文件不出端，解析全程本地。
2. **编码与格式识别**：GBK/UTF-8 探测（BOM + 高频字节启发）；header 行做**格式指纹**（列名集合 hash）匹配 parser 注册表——`packages/importers` 按「来源+版本」注册（`wechat@v1`、`alipay@v1`…）；**格式变动只加新 parser 不改旧**，未识别格式上报格式指纹（不含内容）用于监控。
3. **行解析**：产出中间结构 `ImportRow`（金额→minor units、方向、时间、商户原文、交易单号、支付方式），zod 校验，坏行进「无法解析」分组随确认页展示，不静默丢弃。
4. **三级分类**（成本从零到高）：
   - ① 查 `merchant_category_map`（用户历史学习，目标命中 70%+，零成本）；
   - ② 内置商户词典规则（`packages/importers/rules`，如「滴滴→交通」）；
   - ③ 剩余行批量送 LLM（`classifyMerchants`，每批 50 行，仅送 归一化商户名 + 金额档位 + 方向，见 §6 脱敏）。
5. **指纹去重**：交易单号优先 / 复合指纹降级（10 号 §5），重复行计入 batch 统计并在确认页可见。
6. **批量确认**：按分类分组展示，支持整组改类、单行改类、勾选排除；「疑似与手动记录重复」标记（模糊匹配）；确认后单事务入库，挂 `import_batch`（`draft → committed`），**整批可撤销**。
- 用户在确认页的每次改类回写 `merchant_category_map`（学习闭环）。

## 4. 成本控制

| 机制 | 说明 |
|---|---|
| 服务端限额 | 免费层每日 AI 调用配额（一句话按次、导入按行折算）在 `/api/ai/*` 计数与拒绝；端上仅做展示。防绕过。 |
| 学习缓存 | 商户→分类命中后永不二次调用 LLM（本地 map + 确认页回写） |
| 模型路由 | 一句话解析 → 轻量档；CSV 兜底分类 → 中档批量；绝不用旗舰档 |
| 批量与截断 | 分类请求 50 行/批；商户名截断 32 字符 |
| 匿名词典聚合 | 服务端只聚合「归一化商户名 → 分类」投票（不关联 user_id），生成内置词典增量，持续降低 LLM 触达率 |
| 降级开关 | 供应商故障/预算熔断时服务端返回 `degraded`，端上直接走本地兜底链，不排队重试 |

## 5. 国内合规

- CN 版仅接入境内备案模型（千问/DeepSeek），由服务端按用户 edition 路由；模型清单与备案号记录在 apps/sync 配置。
- 生成内容场景仅为结构化解析与分类，不产出自由文本给用户（降低内容安全面）；AI 财务分析（Phase 2）上线前单独过内容安全评估。
- 用户协议中明示：AI 功能需将脱敏后的输入发送至模型服务商；可在设置中整体关闭 AI（关闭后纯本地记账）。

## 6. 脱敏规则（LLM 请求边界）

| 允许出端 | 禁止出端 |
|---|---|
| 归一化商户名、金额档位（导入分类时金额模糊为档位）、方向、分类 slug 白名单、设备本地时间与时区 | 用户身份信息、账户真实名称（以 `账户A/B` 代号映射，返回后端上还原）、备注全文（一句话记账场景除外——原文即输入）、交易单号、任何链上地址全文（Phase 1 场景送方法签名与协议名，见 13 号 §4） |

## 7. 可测试性

- `ParsedTxn`/`ClassifiedRow` schema 与本地兜底解析器：纯函数单测（中文口语金额/日期语料表驱动，≥80% 覆盖）。
- Provider 实现：录制回放（供应商响应 fixture），不在 CI 打真实 API。
- CSV parser：真实结构的脱敏样例文件（微信/支付宝各版本）入库 `packages/importers/__fixtures__`，端到端断言「样例 → 入库行数/金额总和/去重数」。
- 分流阈值（0.9/0.6）为常量集中定义（`packages/ai/constants.ts`），灰度可调。
