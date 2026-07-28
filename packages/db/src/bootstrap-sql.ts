/** Bootstrap DDL matching TRD-10 (Phase 0 subset). */
export const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  currency TEXT NOT NULL,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  archived_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS category (
  id TEXT PRIMARY KEY,
  parent_id TEXT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT,
  is_system INTEGER NOT NULL DEFAULT 0,
  hidden_at INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS txn (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  account_id TEXT NOT NULL,
  category_id TEXT,
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  base_amount_minor INTEGER NOT NULL,
  base_currency TEXT NOT NULL,
  fx_rate TEXT,
  occurred_at INTEGER NOT NULL,
  merchant TEXT,
  note TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  confidence REAL,
  import_batch_id TEXT,
  chain_activity_id TEXT,
  fingerprint TEXT,
  link_group_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_txn_occurred ON txn(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_txn_account ON txn(account_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_txn_category ON txn(category_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS budget (
  id TEXT PRIMARY KEY,
  category_id TEXT,
  period_type TEXT NOT NULL DEFAULT 'month',
  amount_minor INTEGER NOT NULL,
  start_day INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS oplog (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  op_id TEXT NOT NULL UNIQUE,
  hlc TEXT NOT NULL,
  device_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  op TEXT NOT NULL,
  payload TEXT,
  prev_hash TEXT NOT NULL,
  synced_at INTEGER
);

CREATE TABLE IF NOT EXISTS event (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  ts INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  params TEXT,
  flushed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_event_ts ON event(ts DESC);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  base_currency TEXT NOT NULL DEFAULT 'CNY',
  start_day INTEGER NOT NULL DEFAULT 1,
  edition TEXT NOT NULL DEFAULT 'cn',
  json TEXT
);
`
