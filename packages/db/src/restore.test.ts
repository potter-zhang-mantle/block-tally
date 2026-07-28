import { parseBackup } from '@blocktally/core'
import Database from 'better-sqlite3'
import { desc } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_SQL } from './bootstrap-sql'
import { canonicalOplog, sha256Hex } from './hash'
import { createRepository } from './repository'
import { createRestorer } from './restore'
import { account, budget, category, oplog, schema, txn } from './schema'
import { seedIfEmpty } from './seed'

const TS = 1_700_000_000_000

function openTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(BOOTSTRAP_SQL)
  return drizzle(sqlite, { schema })
}

function makeBackup(overrides: Record<string, unknown> = {}) {
  return {
    schema_version: 1,
    exported_at: '2026-07-27T10:00:00.000Z',
    accounts: [
      {
        id: 'acc-1',
        name: '招行',
        type: 'bank',
        currency: 'CNY',
        icon: '🏦',
        sortOrder: 0,
        archivedAt: null,
        createdAt: TS,
        updatedAt: TS,
        deletedAt: null,
      },
    ],
    categories: [
      {
        id: 'cat-1',
        parentId: null,
        name: '餐饮',
        kind: 'expense',
        slug: 'food.dining',
        icon: '🍜',
        isSystem: 1,
        hiddenAt: null,
        sortOrder: 10,
        createdAt: TS,
        updatedAt: TS,
        deletedAt: null,
      },
    ],
    transactions: [
      {
        id: 'txn-1',
        kind: 'expense',
        accountId: 'acc-1',
        categoryId: 'cat-1',
        amountMinor: 2350,
        currency: 'CNY',
        baseAmountMinor: 2350,
        baseCurrency: 'CNY',
        fxRate: null,
        occurredAt: TS,
        merchant: null,
        note: '午饭',
        source: 'manual',
        status: 'confirmed',
        confidence: null,
        importBatchId: null,
        chainActivityId: null,
        fingerprint: null,
        linkGroupId: null,
        createdAt: TS,
        updatedAt: TS,
        deletedAt: null,
      },
    ],
    budgets: [
      {
        id: 'bud-1',
        categoryId: 'cat-1',
        periodType: 'month',
        amountMinor: 100_000,
        startDay: 1,
        createdAt: TS,
        updatedAt: TS,
        deletedAt: null,
      },
    ],
    ...overrides,
  }
}

/** Parses a fixture through the real validator, as the app does. */
function parsed(input: unknown) {
  const result = parseBackup(input)
  if (!result.ok) throw new Error(`fixture invalid: ${result.errors.join(', ')}`)
  return result.backup
}

describe('createRestorer', () => {
  let db: ReturnType<typeof openTestDb>
  let repo: ReturnType<typeof createRepository>
  let restorer: ReturnType<typeof createRestorer>

  beforeEach(async () => {
    db = openTestDb()
    await seedIfEmpty(db)
    repo = createRepository(db, 'test-device')
    restorer = createRestorer(db, 'test-device')
  })

  describe('guard rails', () => {
    it('refuses to restore over an existing ledger', async () => {
      // Phase 0 restore is replace-only; merging is a Phase 1 concern that
      // needs the sync protocol's conflict rules (TRD-01 §5).
      const accounts = await repo.listAccounts()
      const categories = await repo.listCategories('expense')
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 100,
      })

      await expect(restorer.restore(parsed(makeBackup()))).rejects.toThrow(/已有账目/)
    })

    it('refuses when only budgets exist', async () => {
      await repo.upsertBudget({ categoryId: null, amountMinor: 50_000 })

      await expect(restorer.restore(parsed(makeBackup()))).rejects.toThrow(/已有/)
    })

    it('leaves the existing ledger untouched when it refuses', async () => {
      const accounts = await repo.listAccounts()
      const categories = await repo.listCategories('expense')
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 777,
      })

      await restorer.restore(parsed(makeBackup())).catch(() => undefined)

      const remaining = await repo.listRecentTxns()
      expect(remaining).toHaveLength(1)
      expect(remaining[0]!.amountMinor).toBe(777)
    })

    it('allows restore onto a freshly seeded install', async () => {
      await expect(restorer.restore(parsed(makeBackup()))).resolves.toBeDefined()
    })
  })

  describe('restored content', () => {
    it('writes every collection', async () => {
      const summary = await restorer.restore(parsed(makeBackup()))

      expect(summary).toEqual({ accounts: 1, categories: 1, transactions: 1, budgets: 1 })
      expect(await db.select().from(txn)).toHaveLength(1)
      expect(await db.select().from(budget)).toHaveLength(1)
    })

    it('replaces the seeded account and categories', async () => {
      // Otherwise the restored ledger carries a stray 现金 account and 13
      // preset categories the backup never had.
      await restorer.restore(parsed(makeBackup()))

      const accounts = await db.select().from(account)
      const categories = await db.select().from(category)
      expect(accounts.map((row) => row.name)).toEqual(['招行'])
      expect(categories.map((row) => row.slug)).toEqual(['food.dining'])
    })

    it('preserves ids so the restored ledger keeps its identity', async () => {
      await restorer.restore(parsed(makeBackup()))

      const rows = await db.select().from(txn)
      expect(rows[0]!.id).toBe('txn-1')
      expect(rows[0]!.accountId).toBe('acc-1')
    })

    it('preserves every field, including notes and timestamps', async () => {
      await restorer.restore(parsed(makeBackup()))

      const row = (await db.select().from(txn))[0]!
      expect(row.note).toBe('午饭')
      expect(row.createdAt).toBe(TS)
      expect(row.occurredAt).toBe(TS)
      expect(row.source).toBe('manual')
    })

    it('restores soft-deleted rows as deleted, not as live entries', async () => {
      const input = makeBackup()
      ;(input.transactions as Record<string, unknown>[])[0]!.deletedAt = TS

      await restorer.restore(parsed(input))

      expect(await repo.listRecentTxns()).toHaveLength(0)
      expect(await db.select().from(txn)).toHaveLength(1)
    })

    it('handles an empty backup without leaving seed rows behind', async () => {
      const summary = await restorer.restore(
        parsed(makeBackup({ accounts: [], categories: [], transactions: [], budgets: [] })),
      )

      expect(summary.transactions).toBe(0)
      expect(await db.select().from(account)).toHaveLength(0)
    })
  })

  describe('oplog', () => {
    it('appends one entry per restored row', async () => {
      await restorer.restore(parsed(makeBackup()))

      // 1 account + 1 category + 1 txn + 1 budget
      expect(await db.select().from(oplog)).toHaveLength(4)
    })

    it('builds an unbroken hash chain', async () => {
      // A restore writes rows in one batch; if the chain were computed from a
      // stale read each entry would carry the same prevHash and Phase 1 sync
      // would reject the whole log.
      await restorer.restore(parsed(makeBackup()))

      const rows = await db.select().from(oplog).orderBy(oplog.seq)
      for (let i = 1; i < rows.length; i += 1) {
        const previous = rows[i - 1]!
        const expected = await sha256Hex(
          canonicalOplog({
            opId: previous.opId,
            hlc: previous.hlc,
            deviceId: previous.deviceId,
            tableName: previous.tableName,
            rowId: previous.rowId,
            op: previous.op,
            payload: previous.payload,
            prevHash: previous.prevHash,
          }),
        )
        expect(rows[i]!.prevHash, `link ${i}`).toBe(expected)
      }
    })

    it('gives each entry a distinct op id and increasing hlc counter', async () => {
      await restorer.restore(parsed(makeBackup()))

      const rows = await db.select().from(oplog).orderBy(oplog.seq)
      const opIds = new Set(rows.map((row) => row.opId))
      expect(opIds.size).toBe(rows.length)

      const counters = rows.map((row) => Number(row.hlc.split(':')[1]))
      expect(counters).toEqual([...counters].sort((a, b) => a - b))
    })

    it('leaves the log writable by the repository afterwards', async () => {
      await restorer.restore(parsed(makeBackup()))

      await repo.createTxn({
        kind: 'expense',
        accountId: 'acc-1',
        categoryId: 'cat-1',
        amountMinor: 500,
      })

      const rows = await db.select().from(oplog).orderBy(desc(oplog.seq)).limit(2)
      const [latest, previous] = rows
      const expected = await sha256Hex(
        canonicalOplog({
          opId: previous!.opId,
          hlc: previous!.hlc,
          deviceId: previous!.deviceId,
          tableName: previous!.tableName,
          rowId: previous!.rowId,
          op: previous!.op,
          payload: previous!.payload,
          prevHash: previous!.prevHash,
        }),
      )
      expect(latest!.prevHash).toBe(expected)
    })
  })

  describe('round trip', () => {
    it('survives export → restore with identical content', async () => {
      // The whole point of 换机: what came out must go back in unchanged.
      const accounts = await repo.listAccounts()
      const categories = await repo.listCategories('expense')
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 1234,
        note: '带,逗号 和"引号"',
      })
      await repo.upsertBudget({ categoryId: categories[0]!.id, amountMinor: 60_000 })
      const exported = await repo.exportSnapshot()

      // Fresh device.
      const db2 = openTestDb()
      await seedIfEmpty(db2)
      const repo2 = createRepository(db2, 'device-2')
      await createRestorer(db2, 'device-2').restore(parsed(JSON.parse(JSON.stringify(exported))))

      const reExported = await repo2.exportSnapshot()
      expect(reExported.accounts).toEqual(exported.accounts)
      expect(reExported.categories).toEqual(exported.categories)
      expect(reExported.transactions).toEqual(exported.transactions)
      expect(reExported.budgets).toEqual(exported.budgets)
    })

    it('keeps budgets through the round trip', async () => {
      // Regression: exportSnapshot used to omit budgets entirely, so 换机
      // silently dropped every budget the user had set.
      const categories = await repo.listCategories('expense')
      await repo.upsertBudget({ categoryId: categories[0]!.id, amountMinor: 88_000 })

      const exported = await repo.exportSnapshot()

      expect(exported.budgets).toHaveLength(1)
      expect(exported.budgets[0]!.amountMinor).toBe(88_000)
    })
  })
})
