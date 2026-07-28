import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  currency: text('currency').notNull(),
  icon: text('icon'),
  sortOrder: integer('sort_order').notNull().default(0),
  archivedAt: integer('archived_at'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
})

export const category = sqliteTable('category', {
  id: text('id').primaryKey(),
  parentId: text('parent_id'),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  slug: text('slug').notNull().unique(),
  icon: text('icon'),
  isSystem: integer('is_system').notNull().default(0),
  hiddenAt: integer('hidden_at'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
})

export const txn = sqliteTable('txn', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  accountId: text('account_id').notNull(),
  categoryId: text('category_id'),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull(),
  baseAmountMinor: integer('base_amount_minor').notNull(),
  baseCurrency: text('base_currency').notNull(),
  fxRate: text('fx_rate'),
  occurredAt: integer('occurred_at').notNull(),
  merchant: text('merchant'),
  note: text('note'),
  source: text('source').notNull(),
  status: text('status').notNull().default('confirmed'),
  confidence: real('confidence'),
  importBatchId: text('import_batch_id'),
  chainActivityId: text('chain_activity_id'),
  fingerprint: text('fingerprint'),
  linkGroupId: text('link_group_id'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
})

export const budget = sqliteTable('budget', {
  id: text('id').primaryKey(),
  categoryId: text('category_id'),
  periodType: text('period_type').notNull().default('month'),
  amountMinor: integer('amount_minor').notNull(),
  startDay: integer('start_day').notNull().default(1),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
})

export const oplog = sqliteTable('oplog', {
  seq: integer('seq').primaryKey({ autoIncrement: true }),
  opId: text('op_id').notNull().unique(),
  hlc: text('hlc').notNull(),
  deviceId: text('device_id').notNull(),
  tableName: text('table_name').notNull(),
  rowId: text('row_id').notNull(),
  op: text('op').notNull(),
  payload: text('payload'),
  prevHash: text('prev_hash').notNull(),
  syncedAt: integer('synced_at'),
})

/**
 * Local-only telemetry queue (TRD-01 §1). Deliberately outside the oplog and
 * the export snapshot: these rows never sync, never enter the hash chain and
 * are not part of the user's ledger. `flushedAt` is reserved for Phase 0.5,
 * when the sync service gains an ingest endpoint.
 */
export const event = sqliteTable('event', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ts: integer('ts').notNull(),
  sessionId: text('session_id').notNull(),
  params: text('params'),
  flushedAt: integer('flushed_at'),
})

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey(),
  baseCurrency: text('base_currency').notNull().default('CNY'),
  startDay: integer('start_day').notNull().default(1),
  edition: text('edition').notNull().default('cn'),
  json: text('json'),
})

export const schema = {
  account,
  category,
  txn,
  budget,
  oplog,
  event,
  settings,
}
