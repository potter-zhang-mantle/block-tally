import type { LedgerBackup } from '@blocktally/core'
import { desc, sql } from 'drizzle-orm'
import { createId, nowMs } from './id'
import { buildHlc, genesisHash, hashOplogRow, type OplogInsert } from './oplog-chain'
import { account, budget, category, oplog, txn } from './schema'
import type { AppDatabase } from './seed'

export interface RestoreSummary {
  accounts: number
  categories: number
  transactions: number
  budgets: number
}

export interface Restorer {
  /** Throws when the ledger is not empty; never partially applies. */
  restore: (backup: LedgerBackup) => Promise<RestoreSummary>
  /** Whether a restore is currently allowed. */
  canRestore: () => Promise<boolean>
}

async function countRows(db: AppDatabase, table: typeof txn | typeof budget): Promise<number> {
  const rows = await db.select({ total: sql<number>`count(*)` }).from(table)
  return rows[0]?.total ?? 0
}

/**
 * Full-ledger restore from a JSON export (TRD-01 §5).
 *
 * Phase 0 is replace-only and refuses a non-empty ledger: merging two ledgers
 * needs the conflict rules that arrive with the sync protocol in Phase 1.
 * Seeded rows (the default 现金 account and the preset categories) are not
 * user data, so they are replaced rather than treated as a conflict.
 */
export function createRestorer(db: AppDatabase, deviceId: string): Restorer {
  async function isEmpty(): Promise<boolean> {
    const [txnCount, budgetCount] = await Promise.all([
      countRows(db, txn),
      countRows(db, budget),
    ])
    return txnCount === 0 && budgetCount === 0
  }

  /**
   * Builds the whole oplog batch up front, threading `prevHash` through memory.
   * Reading the tail per row would hand every entry the same predecessor,
   * because nothing is inserted until the transaction runs.
   */
  async function buildChain(
    entries: Array<{ tableName: string; rowId: string; payload: Record<string, unknown> }>,
    startHash: string,
    startCounter: number,
  ): Promise<OplogInsert[]> {
    const ts = nowMs()
    const rows: OplogInsert[] = []
    let prevHash = startHash
    let counter = startCounter

    for (const entry of entries) {
      counter += 1
      const row: OplogInsert = {
        opId: createId(),
        hlc: buildHlc(deviceId, counter, ts),
        deviceId,
        tableName: entry.tableName,
        rowId: entry.rowId,
        op: 'upsert',
        payload: JSON.stringify({ ...entry.payload, schema_version: 1 }),
        prevHash,
        syncedAt: null,
      }
      rows.push(row)
      prevHash = await hashOplogRow(row)
    }

    return rows
  }

  async function chainStart(): Promise<{ hash: string; counter: number }> {
    const previous = await db.select().from(oplog).orderBy(desc(oplog.seq)).limit(1)
    const last = previous[0]
    if (!last) return { hash: await genesisHash(deviceId), counter: 0 }

    const counter = Number(last.hlc.split(':')[1] ?? '0')
    return {
      hash: await hashOplogRow({
        opId: last.opId,
        hlc: last.hlc,
        deviceId: last.deviceId,
        tableName: last.tableName,
        rowId: last.rowId,
        op: last.op as 'upsert' | 'delete',
        payload: last.payload,
        prevHash: last.prevHash,
      }),
      counter: Number.isFinite(counter) ? counter : 0,
    }
  }

  return {
    canRestore: isEmpty,

    async restore(backup) {
      if (!(await isEmpty()))
        throw new Error('本机已有账目或预算，恢复只能在空账本上进行。请先清空本机账本。')

      const start = await chainStart()
      const opRows = await buildChain(
        [
          ...backup.accounts.map((row) => ({
            tableName: 'account',
            rowId: row.id,
            payload: row as unknown as Record<string, unknown>,
          })),
          ...backup.categories.map((row) => ({
            tableName: 'category',
            rowId: row.id,
            payload: row as unknown as Record<string, unknown>,
          })),
          ...backup.transactions.map((row) => ({
            tableName: 'txn',
            rowId: row.id,
            payload: row as unknown as Record<string, unknown>,
          })),
          ...backup.budgets.map((row) => ({
            tableName: 'budget',
            rowId: row.id,
            payload: row as unknown as Record<string, unknown>,
          })),
        ],
        start.hash,
        start.counter,
      )

      // One transaction: a failure halfway must not leave a half-restored
      // ledger that also fails the emptiness check on the next attempt.
      db.transaction((tx) => {
        tx.delete(txn).run()
        tx.delete(budget).run()
        tx.delete(category).run()
        tx.delete(account).run()

        if (backup.accounts.length > 0) tx.insert(account).values(backup.accounts).run()
        if (backup.categories.length > 0) tx.insert(category).values(backup.categories).run()
        if (backup.transactions.length > 0) tx.insert(txn).values(backup.transactions).run()
        if (backup.budgets.length > 0) tx.insert(budget).values(backup.budgets).run()
        if (opRows.length > 0) tx.insert(oplog).values(opRows).run()
      })

      return {
        accounts: backup.accounts.length,
        categories: backup.categories.length,
        transactions: backup.transactions.length,
        budgets: backup.budgets.length,
      }
    },
  }
}
