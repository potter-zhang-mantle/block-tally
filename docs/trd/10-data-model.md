# TRD-10 数据模型与 SQLite Schema

版本：v0.1 · 日期：2026-07-27
关联：[00-overview.md](00-overview.md) · [11-sync-protocol.md](11-sync-protocol.md) · [ADR-003](adr/ADR-003-amount-representation.md)

---

## 1. 通用约定

| 约定 | 规则 | 理由 |
|---|---|---|
| 主键 | UUIDv7 文本（`id TEXT PRIMARY KEY`） | 时间有序利于索引局部性与同步排序；多设备生成无冲突。被否：自增 int（多设备冲突）、UUIDv4（索引碎片化） |
| 软删除 | 统一 `deleted_at INTEGER NULL`（epoch ms）；查询默认过滤 | 同步侧以 oplog delete op 作 tombstone，物理删除只发生在「清空账本」显式操作 |
| 时间戳 | 一律 epoch ms 整数（`created_at` / `updated_at` 全表必备；业务时间独立字段） | 避免时区字符串歧义；展示层转本地时区 |
| 枚举 | TEXT + CHECK 约束 | SQLite 无原生枚举；CHECK 保证边界 |
| 写路径 | 所有写必须经 `packages/db` 的 repository 层 | repository 自动追加 oplog（11 号 §3）并维护 `updated_at`；绕过即破坏同步 |
| 不可变更新 | repository 返回新对象，不原地改传入对象 | 符合全局编码规范 |

## 2. 表清单总览

| 表 | 域 | 阶段 |
|---|---|---|
| account / category / transaction / budget | 核心账务 | Phase 0 |
| import_batch | CSV/链上导入批次 | Phase 0.5（表可随 Phase 0 migration 预建） |
| merchant_category_map | 商户→分类学习缓存 | Phase 0.5（表可随 Phase 0 migration 预建） |
| settings / device | 本地配置与设备身份 | Phase 0 |
| oplog / sync_state | 同步基座 | 表结构 Phase 0 落地，同步启用 Phase 1 |
| wallet_address / chain_activity / fx_rate | 链上与汇率 | Phase 1（CN 构建不建 wallet_address/chain_activity 表） |

## 3. 核心账务表

### 3.1 account 账户

```sql
CREATE TABLE account (
  id          TEXT PRIMARY KEY,            -- UUIDv7
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN
              ('cash','bank','wechat','alipay','credit','crypto_wallet','other')),
  currency    TEXT NOT NULL,               -- ISO 4217，如 'CNY'；crypto_wallet 用本位币
  icon        TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  archived_at INTEGER,                     -- 归档：不出现在记账选择器，历史保留
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted_at  INTEGER
);
```

- `crypto_wallet` 类型账户与 `wallet_address` 1:N 关联（一个「链上钱包」账户可挂多地址）；CN 版不出现该类型（类型校验按 edition 注入允许集）。
- 账户余额**不存列**，由交易聚合计算（core 纯函数），避免双写不一致；性能不足时再加物化缓存（YAGNI）。

### 3.2 category 分类

```sql
CREATE TABLE category (
  id         TEXT PRIMARY KEY,
  parent_id  TEXT REFERENCES category(id), -- 最多两级；parent 为 NULL 即一级
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('expense','income')),
  slug       TEXT NOT NULL UNIQUE,         -- 稳定标识：'food.takeout'，AI/规则映射用
  icon       TEXT,
  is_system  INTEGER NOT NULL DEFAULT 0,   -- 预置分类不可删，只可 hidden
  hidden_at  INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
```

- **slug 是 AI 管道与语义化管道的目标词表**（12 号 §2、13 号 §4）：LLM 只允许输出已存在的 slug，防幻觉分类。
- 预置分类清单（中英双语文案）在 `packages/core/categories.ts` 维护，migration 时 seed。

### 3.3 transaction 账目（主表）

```sql
CREATE TABLE txn (
  id                TEXT PRIMARY KEY,
  kind              TEXT NOT NULL CHECK (kind IN ('expense','income','transfer')),
  account_id        TEXT NOT NULL REFERENCES account(id),
  category_id       TEXT REFERENCES category(id),      -- transfer 腿可为 NULL
  -- 金额（ADR-003）：原币金额 + 本位币金额，均为 minor units 整数
  amount_minor      INTEGER NOT NULL,                  -- 原币金额（分/cent），恒为正
  currency          TEXT NOT NULL,                     -- 原币 ISO 4217
  base_amount_minor INTEGER NOT NULL,                  -- 本位币金额，报表/预算唯一口径
  base_currency     TEXT NOT NULL,
  fx_rate           TEXT,                              -- 折算率十进制字符串；同币种为 NULL
  occurred_at       INTEGER NOT NULL,                  -- 业务发生时间
  merchant          TEXT,
  note              TEXT,
  source            TEXT NOT NULL CHECK (source IN
                    ('manual','ai_text','ai_voice','csv_import','chain')),
  status            TEXT NOT NULL DEFAULT 'confirmed'
                    CHECK (status IN ('pending','confirmed')),
  confidence        REAL,                              -- AI 来源时的解析置信度
  import_batch_id   TEXT REFERENCES import_batch(id),
  chain_activity_id TEXT,                              -- 链上来源回溯（无 FK，CN 版无该表）
  fingerprint       TEXT,                              -- 去重指纹，见 §5
  link_group_id     TEXT,                              -- 关联组：transfer 双腿 / 一笔tx多账目
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
CREATE INDEX idx_txn_occurred  ON txn(occurred_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_txn_account   ON txn(account_id, occurred_at DESC);
CREATE INDEX idx_txn_category  ON txn(category_id, occurred_at DESC);
CREATE UNIQUE INDEX uq_txn_fingerprint ON txn(fingerprint) WHERE fingerprint IS NOT NULL;
```

设计要点：

- **transfer 用双腿两行**（出账腿 + 入账腿，`link_group_id` 相同）：报表按腿聚合天然正确，删除/编辑以组为单位（repository 保证原子）。
- `amount_minor` 恒为正，方向由 `kind` 表达——消灭正负号歧义。
- `status='pending'` 用于 AI 低置信度直录后待确认（12 号 §3）与链上导入初始态；报表默认含 pending 但 UI 标记。
- 表名用 `txn` 避开 SQL 关键字 `transaction`。

### 3.4 budget 预算

```sql
CREATE TABLE budget (
  id           TEXT PRIMARY KEY,
  category_id  TEXT REFERENCES category(id),  -- NULL = 月度总预算
  period_type  TEXT NOT NULL DEFAULT 'month' CHECK (period_type IN ('month')),
  amount_minor INTEGER NOT NULL,              -- 本位币
  start_day    INTEGER NOT NULL DEFAULT 1 CHECK (start_day BETWEEN 1 AND 28),
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
```

- Phase 0 只做月预算（PRD P0 口径），`period_type` 预留扩展。`start_day` 支持「发薪日记账月」。
- 预算执行度 = core 纯函数对 `txn.base_amount_minor` 聚合，不存中间态。

## 4. 金额表示（ADR-003 摘要）

- **法币**：一律 minor units 整数（`INTEGER`，int64 范围内），ISO 4217 货币码。禁止 REAL。
- **crypto 原始量**：只存在于 `chain_activity` 层——`amount_raw TEXT`（十进制大整数字符串）+ `decimals INTEGER` + `symbol TEXT`。18 位精度超 int64 上限，必须字符串；运算用 bigint。
- **折算在导入时一次性发生**：链上账目写入 `txn` 时按交易时点价计算 `base_amount_minor` 并持久化，**永不随行情重算**（消费时点成本语义）。报表/预算引擎只消费 `base_amount_minor`。
- **本位币单一可改**：存于 `settings`；修改触发显式全量重折算迁移（进度条 + 确认），逐笔按 `occurred_at` 查 `fx_rate` 缓存重算。被否多本位并行（报表语义混乱）。
- `fx_rate` 列存十进制字符串（如 `'7.2413'`），仅审计回溯用，不参与再计算。

## 5. 去重指纹

| 来源 | 指纹算法 | 说明 |
|---|---|---|
| 微信/支付宝 CSV | `sha256('wechat:' + 交易单号)` | 账单导出含全局唯一交易单号，第一优先 |
| CSV 单号缺失行 | `sha256(source + occurred_at截断到分钟 + kind + amount_minor + normalize(merchant))` | 降级复合指纹；normalize=去空白/全角转半角/小写 |
| 链上 | `chain_id + ':' + tx_hash + ':' + leg_index` | 一笔 tx 拆多条账目（本体+gas），leg_index 区分 |
| 手动记账 | 无指纹（NULL） | 不参与硬去重 |

- 硬去重：partial UNIQUE 索引（§3.3），导入时冲突行跳过并计入 `import_batch.duplicate_count`。
- 软提示：导入确认页对「手动 vs 导入」做模糊匹配（同日 ±3 分钟 + 同金额 + 同方向 → 标记疑似重复，用户可选合并）；不自动合并。

## 6. 导入与学习表

```sql
CREATE TABLE import_batch (
  id              TEXT PRIMARY KEY,
  source          TEXT NOT NULL CHECK (source IN ('wechat','alipay','chain')),
  file_name       TEXT,
  row_count       INTEGER NOT NULL DEFAULT 0,
  imported_count  INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','committed','reverted')),
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE merchant_category_map (        -- 三级分类管道的第①级（12 号 §4）
  id            TEXT PRIMARY KEY,
  merchant_norm TEXT NOT NULL,              -- 归一化商户名；链上场景存合约地址
  scope         TEXT NOT NULL DEFAULT 'merchant' CHECK (scope IN ('merchant','contract')),
  category_id   TEXT NOT NULL REFERENCES category(id),
  hit_count     INTEGER NOT NULL DEFAULT 1, -- 命中即 +1，用户改类则改指向
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE(merchant_norm, scope)
);
```

- 导入两段式：解析产出挂在 `draft` 批次 → 用户确认页提交为 `committed`；**整批撤销** = 状态改 `reverted` + 组内 txn 软删除（单事务）。

## 7. 同步基座表（结构随 Phase 0 建，启用在 Phase 1）

```sql
CREATE TABLE oplog (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT, -- 本地单调序
  op_id      TEXT NOT NULL UNIQUE,              -- UUIDv7，全局幂等键
  hlc        TEXT NOT NULL,                     -- 'phys_ms:counter:device_short'
  device_id  TEXT NOT NULL,
  table_name TEXT NOT NULL,
  row_id     TEXT NOT NULL,
  op         TEXT NOT NULL CHECK (op IN ('upsert','delete')),
  payload    TEXT,                              -- JSON：变更列集（delete 为 NULL）
  prev_hash  TEXT NOT NULL,                     -- sha256(上一条op规范序列化)，哈希链
  synced_at  INTEGER                            -- NULL=未推送
);
CREATE INDEX idx_oplog_unsynced ON oplog(seq) WHERE synced_at IS NULL;

CREATE TABLE sync_state (  -- 单行表
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  server_seq_cursor  INTEGER NOT NULL DEFAULT 0,  -- 已拉取的服务端序
  last_checkpoint_at INTEGER
);

CREATE TABLE device (      -- 本设备身份（单行）+ 已知同账号设备
  id         TEXT PRIMARY KEY,   -- 随机 UUID，注册到服务端
  is_self    INTEGER NOT NULL DEFAULT 0,
  name       TEXT,
  created_at INTEGER NOT NULL
);
```

- oplog 语义、HLC 规格、哈希链与 checkpoint 见 [11-sync-protocol.md](11-sync-protocol.md)。
- **Phase 0 就开始写 oplog**（成本极低），Phase 1 开启同步时历史操作即可上云，Phase 2 存证复用同一哈希链——这是「oplog 是地基」决策的直接收益。

## 8. 链上与汇率表（仅 Global 版建表）

```sql
CREATE TABLE wallet_address (
  id             TEXT PRIMARY KEY,
  account_id     TEXT NOT NULL REFERENCES account(id), -- 所属 crypto_wallet 账户
  address        TEXT NOT NULL,
  chain_id       INTEGER NOT NULL,                     -- EIP-155
  label          TEXT,
  sync_cursor    TEXT,                                 -- provider 分页游标/块高
  last_synced_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER,
  UNIQUE(address, chain_id)
);

CREATE TABLE chain_activity (   -- 链上原始层：与 txn 分离，重分类不丢原始数据
  id            TEXT PRIMARY KEY,
  wallet_id     TEXT NOT NULL REFERENCES wallet_address(id),
  chain_id      INTEGER NOT NULL,
  tx_hash       TEXT NOT NULL,
  ts            INTEGER NOT NULL,
  semantic_type TEXT NOT NULL,        -- swap/transfer_in/transfer_out/mint/approve/contract_call/gas
  assets_json   TEXT NOT NULL,        -- NormalizedActivity.assets（13 号 §3）
  fee_json      TEXT,
  raw_json      TEXT NOT NULL,        -- provider 原始响应（截断存储，上限 16KB）
  created_at INTEGER NOT NULL,
  UNIQUE(chain_id, tx_hash, wallet_id)
);

CREATE TABLE fx_rate (
  base   TEXT NOT NULL,   -- 'USD' / 'ETH' / coingecko id
  quote  TEXT NOT NULL,   -- 本位币或 USD
  date   TEXT NOT NULL,   -- 'YYYY-MM-DD'（UTC）
  rate   TEXT NOT NULL,   -- 十进制字符串
  source TEXT NOT NULL,   -- 'zerion'/'coingecko'/'frankfurter'
  PRIMARY KEY (base, quote, date)
);
```

- `chain_activity → txn` 生成规则（一笔 tx 可产出多腿）见 [13-chain-data.md](13-chain-data.md) §4。
- CN 构建：drizzle schema 按 edition 分入口，CN 入口不含以上两表（migration 集也分开），保证「CN 库中无链上痕迹」。

## 9. settings（本地 KV，单行 JSON 列或窄表）

存储：本位币 `base_currency`、记账月起始日、AI 每日已用额度缓存、edition、导出偏好、埋点开关。加密敏感项（wrapped MK 等）**不在此表**，存 Keychain/Keystore（14 号 §3）。

## 10. Migration 与导出 Schema 版本化

- migration 由 drizzle-kit 生成、按序号提交进仓库；App 启动时自动前滚；**禁止修改已发布 migration**。
- 导出格式带版本头：JSON 顶层 `{"schema_version": 1, ...}`；CSV 首行注释含版本。导入器按版本路由，旧版本永远可导入（数据主权承诺的一部分）。
- oplog payload 内嵌 `schema_version`，跨版本设备同步时低版本设备提示升级（11 号 §7）。
