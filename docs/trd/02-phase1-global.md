# TRD-02 Phase 1：海外版落地方案（+6–8 周）

版本：v0.1 · 日期：2026-07-27
关联：[11-sync-protocol.md](11-sync-protocol.md) · [13-chain-data.md](13-chain-data.md) · [ADR-006](adr/ADR-006-auth.md)
目标：验证 crypto-native 细分的付费意愿。

---

## 1. 范围与验收

**范围（= PRD P1）**：钱包只读导入（ETH/Base/Arbitrum）、链上交易语义化、多币种 + 本位币折算、E2E 加密云同步（订阅点）、英文本地化、海外上架。

**验收指标**：

| 指标 | 门槛 | 口径 |
|---|---|---|
| 钱包用户订阅转化率 | ≥ 5% | 添加过 ≥1 个 watch 地址的用户中，14 天内开始付费订阅（含试用转正）的比例 |
| 链上账目确认率 | ≥ 60% | pending 链上账目被用户确认（而非长期堆积）的比例——衡量语义化质量 |
| 同步激活率 | — （观测） | 注册账号用户中开启双端同步的比例 |

## 2. 钱包导入用户流

```
设置/钱包页 → 「添加地址」
  → 粘贴地址 or ENS（ENS 经代理解析，viem getEnsAddress）
  → 选链（默认三条全选）→ 选回溯范围（默认 12 个月）
  → 创建 crypto_wallet 账户 + wallet_address 行
  → 后台分页拉取（进度条）→ 语义化 → pending 账目进「待确认」收件箱
  → 用户批量确认（复用 CSV 确认页组件）→ 入报表
```

- 体验红线：拉取与语义化过程中 App 完全可用（后台任务 + 可中断续拉）；大地址（>5000 活动）给出预估时间与「先导入近 3 个月」建议。
- 隐私提示：添加地址即向第三方数据源（经我方代理）查询该地址——在添加页明示，用户知情。

## 3. 多币种与本位币

- 海外默认本位币 USD（可改，改动触发 10 号 §4 的显式重折算迁移）。
- 账目录入支持任意 ISO 4217 币种；法币间汇率按日缓存（frankfurter），crypto 折算见 13 号 §5。
- 报表口径永远单一本位币；明细页展示原币金额 + 折算金额双行。

## 4. 账号体系（ADR-006：magic link 首发）

- 邮箱 magic link：`POST /api/auth/link` 发送一次性登录链接（15 分钟有效，单次使用）→ 点击回 App（deep link `blocktally://auth?token=`）→ 换发 session（httpOnly 不适用于原生，采用短期 access token + 旋转 refresh token，存 expo-secure-store）。
- 实现：Auth.js（next-auth v5）Email provider 或自研两表（`auth_tokens`, `sessions`）——**倾向自研**：需求只有 magic link 一种，Auth.js 的适配成本高于两张表 + 邮件发送（Resend）。
- SIWE（Phase 1.5，可选绑定）：仅作为已有账号的绑定凭证（`POST /api/auth/siwe/bind`，EIP-4361 验签），不做独立注册入口——避免把非重度链上用户挡在外面，也规避苹果对「仅钱包登录」的审核风险。
- 账号与密钥的关系：账号只解锁「密文信箱」访问权；数据解密仍需口令/恢复码（11 号 §5）——登录 ≠ 能读数据，这是零知识的体现。

## 5. 订阅与变现

- **RevenueCat** 管理 iOS/Android IAP（被否自建 StoreKit/Billing 对接：收据校验与跨平台恢复购买的自建成本不值）。
- 服务端：RevenueCat webhook → `subscriptions` 表（Neon）→ 同步/AI 接口按订阅态放行；宽限期 3 天（webhook 延迟容忍）。
- 定价（PRD 口径）：$5–8/月区间，上线 A/B 两档；年付 8 折；试用 14 天。
- 免费层不降级本地功能（核心不变量 4）：到期只停「同步推拉 + 无限 AI + 多钱包（>1 地址）」。

## 6. i18n 与上架

- 文案层：Phase 0 即以 key 组织（`features/*/strings.ts`），Phase 1 引入 i18n 库（i18n-js 或 lingui，开工时定）+ en 全量翻译；日期/货币格式化用 `Intl`。
- 上架清单：
  - [ ] App Store / Play 隐私标签（数据收集=邮箱+匿名统计；账目数据「不收集」——本地+E2E 可如实申报，是卖点也是审核优势）
  - [ ] 出口合规加密申报（App 使用非豁免加密需申报，标准 E2E 场景走豁免声明流程）
  - [ ] watch-only 定位说明（预防被当作「加密钱包」类目审查：无私钥、无交易功能，类目选 Finance）
  - [ ] 订阅条款、恢复购买入口、删除账号入口（商店硬性要求）
  - [ ] 落地页 + 隐私政策/服务条款（blocktally.app 域名，见 PLAN 未决项）

## 7. 里程碑（按周）

| 周 | 交付 |
|---|---|
| W1–2 | 账号（magic link + 设备注册）、密钥流（MK 生成/双 wrap/恢复码 UI）、同步服务 API + Neon schema |
| W3 | sync-client：oplog 打包/推拉/合并/幂等重放；双设备一致性场景测试绿 |
| W4 | checkpoint + 新设备冷启动流；订阅（RevenueCat + webhook + 门禁） |
| W5 | packages/chain：Zerion provider + 语义化 + 折算；钱包导入 UI 流 |
| W6 | Alchemy 兜底路由、待确认收件箱、报表整合链上账目 |
| W7 | i18n 全量、上架材料、beta（TestFlight/Play 内测） |
| W8 | 修尾 + 提审 |

## 8. 风险与依赖

- Zerion API 定价/配额变动 → 代理层限额 + Alchemy 兜底已内建；成本模型每月复核。
- magic link 邮件送达率 → Resend + 域名 SPF/DKIM 配置进部署清单；登录失败路径埋点。
- 苹果对 crypto 相关 App 审核不确定性 → watch-only 定位声明 + 无充值/交易功能；预留一次拒审重提的缓冲周。
