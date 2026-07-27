# TRD-15 测试策略与 CI

版本：v0.1 · 日期：2026-07-27
关联：[00-overview.md](00-overview.md) §4 · 各横切文档的「可测试性/测试要点」节

---

## 1. 分层框架选型

| 层 | 框架 | 覆盖率要求 |
|---|---|---|
| packages/*（core/db/ai/importers/crypto/sync-client/chain） | **Vitest**（v8 coverage） | **≥80%**（lines/branches/functions），CI 硬门槛 |
| apps/mobile 组件 | jest-expo + RN Testing Library | 不计门槛；关键交互组件必测清单制 |
| apps/mobile E2E | **Maestro**（YAML 流程） | 必测清单制 |
| apps/sync API | Vitest + route handler 直测（node 环境） | ≥80% |
| 链上集成 | Vitest + viem + anvil fork 固定区块 | 场景清单制 |
| contracts（Phase 2） | Foundry：forge test / fuzz / invariant | forge coverage ≥90%（合约面小，从严） |

- db 层单测跑 better-sqlite3 内存库（与 expo-sqlite 同 SQLite 语义），migration 前滚 + repository 行为一起测。
- 测试写法遵循全局规范：AAA 结构、行为命名（`returns …` / `throws …` / `falls back …`）。

## 2. 各层必测清单（与横切文档互链）

### core（目标 ~100%）
金额运算（minor units 边界/负数拒绝）、periodWindow（发薪日跨月/闰月/年界）、monthlySummary/categoryBreakdown/budgetProgress/trend（空集、单笔、跨币种已折算集）。

### db / repository
写路径原子性（业务行 + oplog 同事务）、transfer 双腿原子创建/删除、软删除过滤、指纹 UNIQUE 冲突路径、导入批次 draft→committed→reverted 状态机。

### importers（12 号 §7）
GBK/UTF-8 探测、格式指纹路由、微信/支付宝 fixture 端到端（行数/总额/去重数断言）、坏行不静默丢弃、单号缺失降级复合指纹。

### ai
ParsedTxn schema 拒绝越界 slug、本地兜底解析器语料表（中文口语金额/相对日期 ≥50 例）、置信度分流三分支、provider fixture 回放（不打真实 API）。

### crypto
派生/加解密/wrap-unwrap 往返、错误口令解 wrap 必失败、密文篡改必失败（AEAD）、恢复码格式与熵。

### sync-client（11 号 §4）
**双模拟设备场景测试**：并发写不同列合并、同列 HLC 大者胜、delete vs update、乱序投递收敛、重放幂等（重复包）、时钟回拨、checkpoint 冷启动等价性（快照+增量 == 全量重放）。

### chain（13 号 §7）
NormalizedActivity 规范化（Zerion/Alchemy fixture）、anvil fork 三类地址（swap 密集/纯转账/NFT）端到端腿数与折算、无价代币兜底路径。

### apps/sync
鉴权中间件、限额计数与拒绝、magic link 单次使用与过期、「密文不可读」断言（14 号 §6）、RevenueCat webhook 状态机。

### Maestro E2E（必测流）
记一笔→列表可见→报表数字变化→导出文件含该笔；AI 一句话→确认卡→入账；CSV 导入→确认→撤销整批；（Phase 1）添加地址→pending 收件箱→确认→报表整合；双语言启动冒烟。

## 3. CI 流水线（GitHub Actions）

### ci.yml（每 PR，必须绿才可合并）

```
jobs:
  quality:   pnpm lint + typecheck + dependency-cruiser（依赖方向违规即 fail）
  test:      turbo run test --filter=[affected]   # 含覆盖率门槛，包级 80%
  build-cn:  EXPO_PUBLIC_EDITION=cn expo export → 产物符号扫描（§5）
  build-gl:  EXPO_PUBLIC_EDITION=global expo export（可构建性守卫）
  sync:      apps/sync build + API 测试
```

### e2e.yml（main 合并后 / nightly）
Maestro（Maestro Cloud 或自托管 runner）跑必测流；失败自动截图/录屏工件上传。

### contracts.yml（Phase 2，contracts/** 变更触发）
forge fmt --check / forge test -vvv / forge coverage 门槛 / slither 静态扫描。

### 发布
EAS build 四 profile（`{preview,production}×{cn,global}`）手动触发 + tag 触发；apps/sync 走 Vercel 预览/生产（PR 预览环境自动可用）。

## 4. 覆盖率配置要点

- vitest 根配置（packages/config）统一 `coverage.thresholds = { lines: 80, branches: 80, functions: 80 }`；包可上调不可下调。
- 覆盖率只计 packages 与 apps/sync 源码；UI 组件与生成代码（migrations）排除但列必测清单。
- PR 报告：coverage 摘要贴评论（actions 插件），下降超 2% 需 reviewer 显式确认。

## 5. CN 产物符号扫描守卫（ADR-004 的 CI 面）

```bash
# scripts/scan-cn-bundle.sh —— 对 expo export 产物全文扫描
BLACKLIST=('viem' 'eth_call' 'eth_getLogs' 'eth_getBalance' 'wagmi'
           'walletconnect' 'zerion' 'alchemy' 'blocktally/chain"'  # 包名残留
           '0x[a-fA-F0-9]{40}')                                     # 裸地址常量
# 命中任一 → exit 1，PR 红
```

- 白名单机制：极少数误伤词（如文案「区块」）走逐条豁免文件 + reviewer 双人确认。
- 同一脚本反向跑 Global 产物做冒烟（确认 chain 真的被打包），防「静默 stub 化」。

## 6. 测试数据与 fixtures 治理

- `__fixtures__` 全部脱敏（真实结构 + 假数据）；禁止提交真实账单/真实地址活动记录（review checklist）。
- anvil fork 的区块高度与测试地址集中在 `packages/chain/test/constants.ts`，升级链数据 = 显式改常量 + 重新生成断言基线。
