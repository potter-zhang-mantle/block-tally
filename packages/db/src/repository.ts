import { assertPositiveMinor, type TxnKind, type TxnSource } from '@blocktally/core'
import { and, desc, eq, gte, isNull, lt } from 'drizzle-orm'
import { canonicalOplog, sha256Hex } from './hash'
import { createId, nowMs } from './id'
import type { AppDatabase } from './seed'
import { account, category, oplog, settings, txn } from './schema'

export interface CreateTxnInput {
  kind: TxnKind
  accountId: string
  categoryId: string
  amountMinor: number
  currency?: string
  occurredAt?: number
  merchant?: string
  note?: string
  source?: TxnSource
}

export interface LedgerRepository {
  listAccounts: () => Promise<Array<typeof account.$inferSelect>>
  listCategories: (kind?: 'expense' | 'income') => Promise<Array<typeof category.$inferSelect>>
  listRecentTxns: (limit?: number) => Promise<Array<typeof txn.$inferSelect>>
  listTxnsInRange: (startMs: number, endMs: number) => Promise<Array<typeof txn.$inferSelect>>
  getTxn: (id: string) => Promise<typeof txn.$inferSelect | null>
  createTxn: (input: CreateTxnInput) => Promise<typeof txn.$inferSelect>
  softDeleteTxn: (id: string) => Promise<void>
  getSettings: () => Promise<typeof settings.$inferSelect>
  exportSnapshot: () => Promise<{
    schema_version: 1
    exported_at: string
    accounts: Array<typeof account.$inferSelect>
    categories: Array<typeof category.$inferSelect>
    transactions: Array<typeof txn.$inferSelect>
  }>
}

type OplogInsert = {
  opId: string
  hlc: string
  deviceId: string
  tableName: string
  rowId: string
  op: 'upsert' | 'delete'
  payload: string | null
  prevHash: string
  syncedAt: null
}

function buildHlc(deviceId: string, counter: number): string {
  const phys = String(Date.now()).padStart(13, '0')
  const cnt = String(counter).padStart(4, '0')
  return `${phys}:${cnt}:${deviceId.slice(0, 8)}`
}

function runTransaction(db: AppDatabase, fn: (tx: AppDatabase) => void): void {
  db.transaction((tx) => {
    fn(tx as unknown as AppDatabase)
  })
}

export function createRepository(db: AppDatabase, deviceId = 'local-dev'): LedgerRepository {
  let hlcCounter = 0

  async function ensureHlcCounter(): Promise<void> {
    if (hlcCounter > 0) return
    const prev = await db.select().from(oplog).orderBy(desc(oplog.seq)).limit(1)
    const last = prev[0]
    if (!last) return
    const parts = last.hlc.split(':')
    const counter = Number(parts[1] ?? '0')
    if (Number.isFinite(counter) && counter > hlcCounter) hlcCounter = counter
  }

  async function nextPrevHash(): Promise<string> {
    const prev = await db.select().from(oplog).orderBy(desc(oplog.seq)).limit(1)
    const last = prev[0]
    if (!last) return sha256Hex(deviceId)
    return sha256Hex(
      canonicalOplog({
        opId: last.opId,
        hlc: last.hlc,
        deviceId: last.deviceId,
        tableName: last.tableName,
        rowId: last.rowId,
        op: last.op,
        payload: last.payload,
        prevHash: last.prevHash,
      }),
    )
  }

  async function buildOplogRow(params: {
    tableName: string
    rowId: string
    op: 'upsert' | 'delete'
    payload: Record<string, unknown> | null
  }): Promise<OplogInsert> {
    await ensureHlcCounter()
    hlcCounter += 1
    const prevHash = await nextPrevHash()
    return {
      opId: createId(),
      hlc: buildHlc(deviceId, hlcCounter),
      deviceId,
      tableName: params.tableName,
      rowId: params.rowId,
      op: params.op,
      payload: params.payload ? JSON.stringify(params.payload) : null,
      prevHash,
      syncedAt: null,
    }
  }

  return {
    async listAccounts() {
      return db
        .select()
        .from(account)
        .where(and(isNull(account.deletedAt), isNull(account.archivedAt)))
        .orderBy(account.sortOrder)
    },

    async listCategories(kind) {
      const rows = await db
        .select()
        .from(category)
        .where(and(isNull(category.deletedAt), isNull(category.hiddenAt)))
        .orderBy(category.sortOrder)
      if (!kind) return rows
      return rows.filter((row) => row.kind === kind)
    },

    async listRecentTxns(limit = 50) {
      return db
        .select()
        .from(txn)
        .where(isNull(txn.deletedAt))
        .orderBy(desc(txn.occurredAt))
        .limit(limit)
    },

    async listTxnsInRange(startMs, endMs) {
      return db
        .select()
        .from(txn)
        .where(
          and(
            isNull(txn.deletedAt),
            gte(txn.occurredAt, startMs),
            lt(txn.occurredAt, endMs),
          ),
        )
        .orderBy(desc(txn.occurredAt))
    },

    async getTxn(id) {
      const rows = await db
        .select()
        .from(txn)
        .where(and(eq(txn.id, id), isNull(txn.deletedAt)))
        .limit(1)
      return rows[0] ?? null
    },

    async createTxn(input) {
      assertPositiveMinor(input.amountMinor)
      const cfg = await this.getSettings()
      const currency = input.currency ?? cfg.baseCurrency
      const ts = nowMs()
      const id = createId()
      const row = {
        id,
        kind: input.kind,
        accountId: input.accountId,
        categoryId: input.categoryId,
        amountMinor: input.amountMinor,
        currency,
        baseAmountMinor: input.amountMinor,
        baseCurrency: cfg.baseCurrency,
        fxRate: null,
        occurredAt: input.occurredAt ?? ts,
        merchant: input.merchant ?? null,
        note: input.note ?? null,
        source: input.source ?? 'manual',
        status: 'confirmed',
        confidence: null,
        importBatchId: null,
        chainActivityId: null,
        fingerprint: null,
        linkGroupId: null,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      }

      const opRow = await buildOplogRow({
        tableName: 'txn',
        rowId: id,
        op: 'upsert',
        payload: { ...row, schema_version: 1 },
      })

      runTransaction(db, (tx) => {
        tx.insert(txn).values(row).run()
        tx.insert(oplog).values(opRow).run()
      })

      return row
    },

    async softDeleteTxn(id) {
      const ts = nowMs()
      const opRow = await buildOplogRow({
        tableName: 'txn',
        rowId: id,
        op: 'delete',
        payload: null,
      })

      runTransaction(db, (tx) => {
        tx.update(txn).set({ deletedAt: ts, updatedAt: ts }).where(eq(txn.id, id)).run()
        tx.insert(oplog).values(opRow).run()
      })
    },

    async getSettings() {
      const rows = await db.select().from(settings).where(eq(settings.id, 1)).limit(1)
      const row = rows[0]
      if (!row) throw new Error('settings not seeded')
      return row
    },

    async exportSnapshot() {
      const [accounts, categories, transactions] = await Promise.all([
        db.select().from(account).where(isNull(account.deletedAt)),
        db.select().from(category).where(isNull(category.deletedAt)),
        db.select().from(txn).where(isNull(txn.deletedAt)),
      ])
      return {
        schema_version: 1 as const,
        exported_at: new Date().toISOString(),
        accounts,
        categories,
        transactions,
      }
    },
  }
}
