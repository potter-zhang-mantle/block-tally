# TRD-00 架构总览

版本：v0.1 · 日期：2026-07-27
上游：[../02-prd.md](../02-prd.md) · [../03-mvp-roadmap.md](../03-mvp-roadmap.md) · 写作蓝图：[PLAN.md](PLAN.md)

---

## 1. 范围与阅读地图

本文档定义块账 BlockTally 的系统架构、代码组织与双版本构建策略。功能需求见 PRD，阶段划分见 roadmap，本文不复述。

| 想了解 | 去哪读 |
|---|---|
| 数据库表结构、金额精度、去重 | [10-data-model.md](10-data-model.md) |
| 多设备同步、加密、密钥 | [11-sync-protocol.md](11-sync-protocol.md) |
| AI 解析、CSV 导入、LLM 成本 | [12-ai-pipeline.md](12-ai-pipeline.md) |
| 链上数据导入与折算 | [13-chain-data.md](13-chain-data.md) |
| 威胁模型与安全对策 | [14-security-threat-model.md](14-security-threat-model.md) |
| 测试与 CI | [15-testing-ci.md](15-testing-ci.md) |
| 各阶段落地细节 | [01](01-phase0-domestic.md)（含 Phase 0.5） / [02](02-phase1-global.md) / [03](03-phase2-moat.md) |
| 关键取舍的完整论证 | [adr/](adr/) 目录，索引见 §8 |

## 2. 系统架构

```
┌───────────────────────── 客户端 apps/mobile（Expo / React Native）─────────────────────────┐
│                                                                                          │
│  UI 层（expo-router）      记账 / 报表 / 预算 / 导入确认 / 设置                                │
│       │                                                                                  │
│  领域层 packages/core      纯函数：Money、预算引擎、报表聚合、周期计算 —— 零 I/O、零依赖          │
│       │                                                                                  │
│  数据层 packages/db        drizzle-orm + expo-sqlite(SQLCipher)；repository 写路径           │
│       │                    每次写自动追加 oplog（见 11 号 §3）                                │
│       │                                                                                  │
│  ├─ packages/importers    微信/支付宝 CSV 解析、指纹去重                                     │
│  ├─ packages/ai           LLM 输出 schema + prompt（调用走 sync 服务代理）                    │
│  ├─ packages/sync-client  oplog 打包/HLC/合并 + 加密封装                                    │
│  ├─ packages/crypto       libsodium 封装：Argon2id、XChaCha20-Poly1305、key wrap            │
│  └─ packages/chain        链上数据源与语义化【仅 Global 版打包】                               │
└──────────────┬───────────────────────────────────────────────────────────────────────────┘
               │ ①密文 oplog/快照（零知识）  ②AI 代理请求（脱敏后明文，不落盘）
┌──────────────▼──────────── 服务端 apps/sync（Next.js App Router / Vercel）──────────────────┐
│  /api/ops /api/snapshot   密文信箱：只存 (user, device, seq, ciphertext)                     │
│  /api/ai/*                LLM 代理：鉴权、限额、供应商路由（千问/DeepSeek/海外）                │
│  /api/auth/*              magic link 登录、设备注册                                         │
│  存储：Neon Postgres（Vercel 集成）—— 用户/设备/订阅/密文流水，无账目明文                        │
└──────────────┬───────────────────────────────────────────────────────────────────────────┘
               │ 仅 Global 版
┌──────────────▼──────────── 链上数据层（第三方 API + 公链）─────────────────────────────────────┐
│  Zerion API（首选）/ Alchemy（兜底）/ CoinGecko+frankfurter（币价汇率）                        │
│  Phase 2：LedgerAnchor 合约（Base）· 共享账本合约                                             │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

数据流向要点：

- **账目明文只存在于用户设备**。同步链路上是密文，AI 链路上是脱敏后的最小必要字段（见 12 号 §6），且服务端不落盘。
- AI 与同步是**可选增强**：断网/不登录时，手动记账、报表、导出全部可用（核心不变量 1）。

## 3. 技术栈锚定

| 层 | 选型 | 版本策略 |
|---|---|---|
| 移动端 | Expo（managed workflow）+ expo-router + React Native | 开工日锁定最新稳定 SDK，写入根 README；SDK 升级走独立 PR |
| 本地库 | expo-sqlite（启用 SQLCipher config plugin）+ drizzle-orm | drizzle 锁 minor |
| 状态管理 | React 内建（context + hooks）+ TanStack Query（服务端状态） | 不引入全局 store，除非报表页性能证明需要（YAGNI） |
| 服务端 | Next.js App Router（Node runtime，Fluid Compute 默认） | 随 Vercel 平台 |
| 服务端存储 | Neon Postgres（Vercel Marketplace 集成）+ drizzle-orm | — |
| 加密 | libsodium（react-native-libsodium / libsodium-wrappers） | 只封装、不自研原语 |
| 链上 | viem v2（只读 client，不引入 wagmi——无签名场景） | 锁 minor |
| Schema 校验 | zod（端与服务端共享 schema 包） | — |
| 合约 | Solidity + Foundry（Phase 2） | — |
| 包管理/编排 | pnpm workspace + Turborepo | — |

## 4. Monorepo 结构与依赖方向

```
blocktally/
├── apps/
│   ├── mobile/          # Expo RN，双 edition 入口（cn / global）
│   └── sync/            # Next.js：同步密文信箱 + AI 代理 + 账号 + 订阅 webhook
├── packages/
│   ├── core/            # 领域纯函数与类型（Money、预算、报表、周期）
│   ├── db/              # drizzle schema + migrations + repository
│   ├── importers/       # CSV 解析器（版本化注册）+ 指纹
│   ├── ai/              # LLM Provider 接口、prompt、zod 输出 schema
│   ├── crypto/          # libsodium 封装（派生/加解密/wrap）
│   ├── sync-client/     # oplog 生成/合并/HLC/打包加密
│   ├── chain/           # ChainDataSource + 语义化 + 折算【仅 Global】
│   ├── chain-stub/      # 与 chain 同接口的空实现【CN 构建替身】
│   └── config/          # 共享 tsconfig / eslint / vitest 预设
├── contracts/           # Foundry（Phase 2 才建）
└── docs/
```

依赖方向（CI 以 dependency-cruiser 强制，违反即 fail）：

```
apps/mobile ──▶ core, db, importers, ai, crypto, sync-client, chain|chain-stub
apps/sync   ──▶ core, ai            （禁止 db：服务端无账目 schema，无明文能力）
sync-client ──▶ db, crypto, core
db / importers / ai / chain ──▶ core
core / crypto ──▶ （零内部依赖）
```

规则：

- `core` 是唯一的领域真理源：Money 运算、预算/报表计算全部为纯函数，便于 100% 单测覆盖。
- `chain` 与 `chain-stub` 导出**完全相同的 TypeScript 接口**（`ChainModule`），类型层面由同一份 `chain-api.d.ts` 约束，实现互换。
- 禁止包间深路径导入（只允许包入口），保证 stub 替换的完备性。

## 5. CN / Global 双版本构建剥离（ADR-004）

目标：国内构建产物中**编译层不存在**任何链上代码与依赖（viem、合约地址、RPC 方法名），且可被 CI 证明——运行时 feature flag 不满足过审要求。

四层机制：

1. **包级隔离**：链上能力只存在于 `@blocktally/chain`；app 层永远 `import { chainModule } from '@blocktally/chain'`（经别名）。
2. **Metro 构建期解析替换**：`metro.config.js` 自定义 `resolveRequest`——`EXPO_PUBLIC_EDITION=cn` 时把 `@blocktally/chain` 解析到 `@blocktally/chain-stub`。viem 及其传递依赖因此不进 CN bundle。tree-shaking 之外的硬保证。
3. **独立应用身份**：`app.config.ts` 按 edition 输出：
   - CN：`com.blocktally.cn`，中文名「块账」，权限清单最小化，无任何链上相关声明；
   - Global：`app.blocktally.global`，名 BlockTally；
   - EAS 四个 profile：`{preview,production} × {cn,global}`。
4. **CI 符号扫描守卫**（见 15 号 §5）：对 CN 版 `expo export` 产物做字符串扫描，黑名单命中即 fail：`viem`、`eth_call`、`eth_getLogs`、`0x` 开头的已知合约地址、`wallet`（词边界）等。

UI 层约束：CN 版不存在「钱包」入口的任何残留（路由、文案、图标资源按 edition 分目录，CN 目录内无链上资源文件）。

## 6. 核心不变量

任何后续设计、PR、重构不得违反（列入 code review checklist）：

1. **本地优先**：无网络时记账/报表/预算/导出全部可用；
2. **服务端零知识**：apps/sync 只接触密文与脱敏 AI 请求，永无账目明文落盘；
3. **链上无明文**：链只承载哈希证明与多方共识（Phase 2），永不承载账目内容；
4. **导出永远免费**：全量 CSV/JSON 导出无订阅墙、无数量限制；
5. **CN 构建零链上代码**：编译层剥离且 CI 可证明。

## 7. 名词表

| 术语 | 含义 |
|---|---|
| edition | 构建版本维度：`cn`（国内）/ `global`（海外） |
| MK (Master Key) | 随机 32B 数据主密钥，加密同步数据；见 11 号 §5 |
| KEK | Key Encryption Key，由口令或恢复码派生，用于 wrap MK |
| oplog | 本地操作日志，同步与 Phase 2 存证的共同基座 |
| HLC | Hybrid Logical Clock，混合逻辑时钟，用于多设备全序 |
| checkpoint | 加密全量快照，避免新设备重放全部 oplog |
| watch 地址 | 用户添加的只读钱包地址，无私钥无签名 |
| 语义化 | 把链上原始交易翻译为记账语义（gas→手续费等） |
| 本位币 | 报表与预算的统一计价货币，单一可改（见 10 号 §4） |

## 8. ADR 索引

| ADR | 决策 | 关联文档 |
|---|---|---|
| [ADR-001](adr/ADR-001-sync-protocol.md) | 同步协议：加密 oplog + checkpoint | 11 号 |
| [ADR-002](adr/ADR-002-key-management.md) | 密钥：随机 MK + 双 wrap | 11 号 |
| [ADR-003](adr/ADR-003-amount-representation.md) | 金额：minor units + crypto 隔离层 | 10 号 |
| [ADR-004](adr/ADR-004-edition-split.md) | 双版本剥离机制 | 本文 §5 |
| [ADR-005](adr/ADR-005-launch-chains.md) | 首发链 ETH+Base+Arbitrum | 13 号 |
| [ADR-006](adr/ADR-006-auth.md) | magic link 首发 | 02 号 |
| [ADR-007](adr/ADR-007-llm-provider.md) | 千问主 + DeepSeek 备 | 12 号 |
| [ADR-008](adr/ADR-008-shared-ledger.md) | 共享账本：乐观提交 + 挑战期 | 03 号 |
| [ADR-009](adr/ADR-009-sqlcipher-deferred.md) | Phase 0 MVP 暂缓 SQLCipher（已 Superseded） | 14 号 |
