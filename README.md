# BlockTally MVP

Expo SDK **57**（开工日锁定）。

## 开发

```bash
pnpm install
pnpm test
pnpm --filter @blocktally/mobile start
```

### 埋点上报（本地联调）

匿名使用统计先写本机 `event` 队列，再批量 POST 到 `apps/sync`。未设置 `EXPO_PUBLIC_SYNC_URL` 时不上报（Expo Go 默认如此）。

```bash
# terminal 1 — 内存入库，重启进程会丢数据（Neon 接线另 PR）
pnpm --filter @blocktally/sync dev

# terminal 2
EXPO_PUBLIC_SYNC_URL=http://localhost:3000 pnpm --filter @blocktally/mobile start
```

可选：服务端设 `TELEMETRY_INGEST_TOKEN`，客户端设同值的 `EXPO_PUBLIC_TELEMETRY_TOKEN`。

## 设计系统

界面依据 **BlockTally Design System v1.0**（Claude Design 项目 `BlockTally-Design-System.dc.html`）实现。

- Token：`apps/mobile/lib/theme/` — `palette.ts`（色阶原值，全 App 唯一出现 hex 的地方）、
  `colors.ts`（语义角色，light / dark 同构）、`tokens.ts`（间距 / 圆角 / 字阶 / 层级 / 动效）
- 组件库：`apps/mobile/components/ui/` — 对应设计稿 §05 核心组件
- 业务组合：`apps/mobile/components/ledger/`

约定：

- 金额一律走 `<Amount>`（IBM Plex Mono 定位的等宽 + `tabular-nums`），列表小数点必须对齐
- 分类图标用**单字汉字**而非 emoji，由 `categoryMark()` 从分类名派生，与 `category.slug` 一一对应
- 支出不用红色（红只留给删除与负余额），语义色一屏最多两种
- 深色 token（`darkColors`）已定义但 Phase 0 未启用，供 Global 版使用

## Phase 0 MVP 已包含

- 3 秒手动记账（方案 A：金额优先 · 自定义数字键盘 + 分类横条 + `+` 连加 + 快速回填日期）
- 首页：本月结余卡（含预算余额）、按日分组流水、`本地 · 未同步` 常驻状态
- 报表：分类占比环图、近 6 个月趋势、预算执行
- 预算：总预算（还能花 / 日均可花）+ 分类预算增删改
- 账户：净资产聚合、资金 / 信用分组
- 我的：「你的数据现在在哪」、JSON / CSV 全量导出（永久免费、不带锁）
- 本地 SQLite（expo-sqlite）+ oplog 追加写路径（txn 与 budget 变更均入链）
- 匿名埋点本地队列 + `apps/sync` `/api/telemetry` 冲洗（内存存储；Neon/Vercel 另 PR）
- CN 构建使用 `@blocktally/chain-stub`

## 尚未做（按 TRD 后续周）

- SQLCipher 全库加密（见 [ADR-009](docs/trd/adr/ADR-009-sqlcipher-deferred.md)：MVP 暂缓，内测前必须落地）
- 埋点 Neon 持久化 + Vercel 部署 + 看板
- 设计稿中依赖后续能力的界面：Onboarding、AI 一句话记账、账单 CSV 导入确认、订阅付费墙、
  Global 深色版 / Wallet import / 链上语义化
- AI 一句话 / CSV 导入（Phase 0.5）
- 云同步 / 账号（Phase 1）
