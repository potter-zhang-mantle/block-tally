# TRD 写作蓝图与进度清单 — 块账 BlockTally

日期：2026-07-27
性质：本目录（docs/trd/）全部技术设计文档的写作计划、结构约定与进度跟踪。
上游依据：[../02-prd.md](../02-prd.md) · [../03-mvp-roadmap.md](../03-mvp-roadmap.md)

---

## 1. 已拍板的关键决策（TRD 写作前提）

| 决策点 | 结论 | 记录位置 |
|---|---|---|
| TRD 结构 | 完整拆分：1 总览 + 3 阶段 + 6 横切 + ADR，单文件 ≤800 行 | 本文件 |
| Phase 1 首发链 | ETH + Base + Arbitrum（EVM only） | ADR-005 |
| 海外账号体系 | 邮箱 magic link 首发；SIWE 为 Phase 1.5 可选绑定 | ADR-006 |
| 国内 LLM | 通义千问主 + DeepSeek 备（服务端代理 + 抽象层热切换） | ADR-007 |

## 2. 文档结构与分工约定

- **阶段文档（01/02/03）**写「做什么、何时做、验收标准」；**横切文档（10–15）**写「怎么做」；阶段文档引用横切文档章节，不复制内容。
- **ADR（adr/）**：一个关键技术取舍一份，固定结构：背景 → 决策 → 理由 → 被否方案 → 后果。
- 单文件 ≤800 行；TRD 引用 PRD/roadmap 不复制；阶段验收指标沿用 PRD 第 6 节口径。

## 3. 交付文件清单与进度

| 文件 | 内容摘要 | 状态 |
|---|---|---|
| PLAN.md | 本写作蓝图 | ✅ |
| 00-overview.md | 架构总览、技术栈锚定、monorepo 结构与依赖方向、CN/Global 双版本构建剥离、核心不变量、ADR 索引 | ✅ |
| 01-phase0-domestic.md | Phase 0 核心账本（手动记账/报表/导出）+ Phase 0.5 AI/CSV；按周里程碑、阻塞级未决项 | ✅ |
| 02-phase1-global.md | 海外版：watch 地址导入流程、多币种本位币、E2E 同步上线、magic link 账号 + RevenueCat 订阅、i18n、上架清单 | ✅ |
| 03-phase2-moat.md | LedgerAnchor 存证合约、共享账本（GroupKey + 乐观提交/挑战期）、AI 财务分析、「不做」边界 | ✅ |
| 10-data-model.md | SQLite 全表设计、UUIDv7 主键、软删除、金额表示（法币 minor units / crypto 原始量隔离）、去重指纹 | ✅ |
| 11-sync-protocol.md | 加密 oplog + 快照 checkpoint、HLC、列级 LWW、哈希链、密钥双 wrap、Neon 密文信箱、API 设计 | ✅ |
| 12-ai-pipeline.md | 一句话记账（schema/置信度分流/兜底链）、CSV 六段流水线、成本控制、LLMProvider 抽象、服务端代理 | ✅ |
| 13-chain-data.md | ChainDataSource 抽象、NormalizedActivity 规格、三层语义化、交易时点折算、增量游标、链注册表 | ✅ |
| 14-security-threat-model.md | 资产×STRIDE×对策矩阵、SQLCipher、LLM 脱敏、同步攻击面、metadata 泄露声明、供应链 | ✅ |
| 15-testing-ci.md | 各层测试框架、80% 覆盖率门槛、CI 流水线（含 CN 产物链上符号扫描守卫） | ✅ |
| adr/ADR-001~008 | 8 份决策记录（见 §5） | ✅ |
| ../../README.md | 文档索引加入 docs/trd/ 入口 | ✅ |

> 状态图例：✅ 完成 · ⬜ 待写。每完成一份文档更新本表。

## 4. 关键设计基准（各文档保持一致）

- **Monorepo**：pnpm + Turborepo；`apps/{mobile,sync}` + `packages/{core,db,importers,ai,crypto,sync-client,chain,chain-stub,config}` + `contracts/`（Foundry 独立 workspace）。
- **依赖方向单向**：`apps → packages`；`core` 零依赖；`db/ai/importers/chain → core`；`sync-client → db + crypto`；`apps/sync` 永不引入 `db`（服务端零账目明文）。CI 用 dependency-cruiser 强制。
- **核心不变量**（任何设计不得违反）：
  1. 本地优先——无网时全部核心功能可用；
  2. 服务端零知识——同步服务只存密文，永无账目明文；
  3. 链上无明文——链只承载哈希证明与多方共识；
  4. 导出永远免费——CSV/JSON 全量导出不设订阅墙；
  5. CN 构建零链上代码——编译层剥离，CI 可证明。
- **未决项写法**：国内 Android 分发/软著/ICP 备案、微信支付宝支付接入时点 → 在 01-phase0 列为**阻塞级未决项**，不虚构方案。

## 5. ADR 清单（12 个决策点的归属）

| ADR | 决策 | 状态 |
|---|---|---|
| ADR-001 | 同步协议：加密 oplog + checkpoint（否：全量快照、CRDT） | ✅ |
| ADR-002 | 密钥管理：随机 MK + 口令 KEK 与恢复码双 wrap | ✅ |
| ADR-003 | 金额表示：法币 minor units 整数 + crypto 原始量隔离层 | ✅ |
| ADR-004 | 双版本剥离：Metro resolveRequest + chain-stub + 独立包名 + CI 符号扫描 | ✅ |
| ADR-005 | 首发链：ETH + Base + Arbitrum（已拍板） | ✅ |
| ADR-006 | 账号体系：magic link 首发（已拍板） | ✅ |
| ADR-007 | 国内 LLM：千问主 + DeepSeek 备（已拍板） | ✅ |
| ADR-008 | 共享账本共识：乐观提交 + 挑战期（否：逐笔多签） | ✅ |
| ADR-009 | Phase 0 MVP 暂缓 SQLCipher → **Superseded**（已落地） | ✅ |

不单独立 ADR、在横切文档内以「推荐/被否」记录的决策：AI 调用路径=服务端代理（12 号）、语音输入=系统键盘听写（12 号）、同步后端存储=Neon Postgres（11 号）、本地库加密=SQLCipher（14 号）、订阅基础设施=RevenueCat（02 号）、本位币=单一可改（10 号）。

## 6. 写作顺序（依赖排序）

```
00-overview → 10-data-model → 11-sync-protocol(+ADR-001/002) → 12-ai-pipeline
→ 01-phase0 → 13-chain-data → 02-phase1 → 14-security / 15-testing-ci
→ 03-phase2 → 其余 ADR → README 索引
```

## 7. 完成后的验证清单

- [x] 每份文档 ≤800 行（实测最大 262 行，`wc -l` 2026-07-27）
- [x] 阶段文档引用的横切章节真实存在（互链脚本校验，零 broken link）
- [x] 12 个决策点全部有归属（8 ADR + 6 个文内决策，见 §5）
- [x] TRD 功能范围 ↔ PRD P0/P1/P2 一一对应，无 TRD 私自扩 scope
- [x] ADR 与 00-overview 的索引互链完整
