# BlockTally MVP

Expo SDK **57**（开工日锁定）。

## 开发

```bash
pnpm install
pnpm test
```

本地库已启用 **SQLCipher**（密钥在 SecureStore）。**不能用 Expo Go**——需 custom dev client：

```bash
# 本机原生（首次或改了原生插件后）
pnpm --filter @blocktally/mobile exec expo prebuild
pnpm --filter @blocktally/mobile ios      # 或 android

# 或 EAS development 包
pnpm --filter @blocktally/mobile exec eas build --profile development --platform ios
```

仅改 JS 时可用已装好的 dev client + Metro：

```bash
pnpm --filter @blocktally/mobile start
```

验证清单：记账 → 杀进程再开数据仍在；设备上 `blocktally.db` 文件头**不是**明文 `SQLite format 3`。

### 埋点上报（本地联调）

匿名使用统计先写本机 `event` 队列，再批量 POST 到 `apps/sync`。

**`pnpm dev` 默认不上报**——未设置 `EXPO_PUBLIC_SYNC_URL` 时 flush 是 no-op。需要两个终端，且 Metro 必须带上 URL 再启动（改 env 后要重启）：

```bash
# terminal 1
pnpm dev:sync

# terminal 2（不要用裸 pnpm dev）
pnpm dev:telemetry
```

约 1.5s 后 Metro 日志会出现 `[analytics] flushing N → http://localhost:3000/api/telemetry`，sync 终端会出现 `[telemetry] device=… accepted=…`。

若只看到 `[analytics] flush skipped: set EXPO_PUBLIC_SYNC_URL=…`，说明 Metro 没吃到环境变量。

可选：服务端设 `TELEMETRY_INGEST_TOKEN`，客户端设同值的 `EXPO_PUBLIC_TELEMETRY_TOKEN`。

### 埋点持久化（Neon）

未设置 `DATABASE_URL` 时，`apps/sync` 仍用**进程内存**（重启即丢）。接上 Neon 后写入 `telemetry_events` 表：

1. 在 [Neon Console](https://console.neon.tech) 建一个免费项目，复制连接串  
2. 在 `apps/sync/.env.local`（勿提交）写入：

```bash
DATABASE_URL=postgresql://…@….neon.tech/neondb?sslmode=require
```

3. 建表（也可省略——首次 ingest 会 `CREATE IF NOT EXISTS`）：

```bash
DATABASE_URL=postgresql://… pnpm --filter @blocktally/sync db:migrate
```

4. `pnpm dev:sync` 后访问 `http://localhost:3000/api/health`，应看到 `"storage":"neon"`。

查询示例（Neon SQL Editor）：

```sql
SELECT name, count(*) FROM telemetry_events GROUP BY 1 ORDER BY 2 DESC;
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY (params->>'duration_ms')::float)
  FROM telemetry_events WHERE name = 'txn_saved' AND params ? 'duration_ms';
```

### 部署到 Vercel（+ Neon）

生产域名（已部署）：**https://sync-eight-liard.vercel.app**

`GET /api/health` 当前若返回 `"storage":"memory"`，说明还没接 Neon；接上 `DATABASE_URL` 后变为 `"neon"`。

`apps/sync` 已配好 monorepo 的 `vercel.json`（Root Directory = `apps/sync`）。

1. **Neon**：在 [console.neon.tech](https://console.neon.tech) 建免费项目，复制连接串；或在 Vercel 项目页 → Storage → 创建 Neon
2. **写入 Vercel env**（Production + Preview）：

```bash
cd /Users/potterzhang/code/ledger
printf '%s' 'postgresql://…' | pnpm dlx vercel env add DATABASE_URL production --scope potter-zhang-mantles-projects
printf '%s' 'postgresql://…' | pnpm dlx vercel env add DATABASE_URL preview --scope potter-zhang-mantles-projects
pnpm dlx vercel --prod --yes --scope potter-zhang-mantles-projects --archive=tgz
```

也可在 Dashboard → Project `sync` → Settings → Environment Variables 粘贴。

3. （可选）在 Neon SQL Editor 跑 [`apps/sync/db/telemetry.sql`](apps/sync/db/telemetry.sql)；不跑也行，首次 ingest 会自动建表
4. 打开 `https://sync-eight-liard.vercel.app/api/health`，确认 `"storage":"neon"`
5. **App** 指向生产：

```bash
EXPO_PUBLIC_SYNC_URL=https://sync-eight-liard.vercel.app
EXPO_PUBLIC_TELEMETRY_TOKEN=<与 Vercel 的 TELEMETRY_INGEST_TOKEN 相同>
```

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
- 本地 SQLite（expo-sqlite + **SQLCipher**，密钥存 SecureStore）+ oplog 追加写路径（txn 与 budget 变更均入链）
- 匿名埋点本地队列 + `apps/sync` `/api/telemetry` 冲洗（可选 Neon 持久化）
- CN 构建使用 `@blocktally/chain-stub`

## 尚未做（按 TRD 后续周）

- 埋点看板 UI（生产 sync 已上 Vercel；Neon 持久化待接 `DATABASE_URL`）
- 设计稿中依赖后续能力的界面：Onboarding、AI 一句话记账、账单 CSV 导入确认、订阅付费墙、
  Global 深色版 / Wallet import / 链上语义化
- AI 一句话 / CSV 导入（Phase 0.5）
- 云同步 / 账号（Phase 1）
