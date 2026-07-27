import Database from 'better-sqlite3'
import { asc } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_SQL } from './bootstrap-sql'
import { canonicalOplog, sha256Hex } from './hash'
import { createRepository } from './repository'
import { oplog, schema } from './schema'
import { seedIfEmpty } from './seed'

function openTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(BOOTSTRAP_SQL)
  return drizzle(sqlite, { schema })
}

describe('createRepository', () => {
  let repo: ReturnType<typeof createRepository>
  let db: ReturnType<typeof openTestDb>

  beforeEach(async () => {
    db = openTestDb()
    await seedIfEmpty(db)
    repo = createRepository(db, 'test-device')
  })

  it('seeds default cash account and system categories', async () => {
    const accounts = await repo.listAccounts()
    const categories = await repo.listCategories('expense')
    expect(accounts.length).toBe(1)
    expect(categories.length).toBeGreaterThan(5)
  })

  it('creates a txn and lists it', async () => {
    const accounts = await repo.listAccounts()
    const categories = await repo.listCategories('expense')
    const created = await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 2350,
    })

    expect(created.amountMinor).toBe(2350)
    const recent = await repo.listRecentTxns()
    expect(recent[0]?.id).toBe(created.id)
  })

  it('lists txns inside an occurred_at range only', async () => {
    const accounts = await repo.listAccounts()
    const categories = await repo.listCategories('expense')
    const inRange = await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 100,
      occurredAt: new Date(2026, 6, 10).getTime(),
    })
    await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 200,
      occurredAt: new Date(2026, 5, 10).getTime(),
    })

    const start = new Date(2026, 6, 1).getTime()
    const end = new Date(2026, 7, 1).getTime()
    const rows = await repo.listTxnsInRange(start, end)
    expect(rows.map((r) => r.id)).toEqual([inRange.id])
  })

  it('soft-deletes a txn and hides it from getTxn', async () => {
    const accounts = await repo.listAccounts()
    const categories = await repo.listCategories('expense')
    const created = await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 100,
    })
    await repo.softDeleteTxn(created.id)
    const recent = await repo.listRecentTxns()
    expect(recent.find((t) => t.id === created.id)).toBeUndefined()
    expect(await repo.getTxn(created.id)).toBeNull()
  })

  it('writes oplog with a real hash chain', async () => {
    const accounts = await repo.listAccounts()
    const categories = await repo.listCategories('expense')
    await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 100,
    })
    await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 200,
    })

    const ops = await db.select().from(oplog).orderBy(asc(oplog.seq))
    expect(ops.length).toBe(2)
    expect(ops[0]!.prevHash).toBe(await sha256Hex('test-device'))
    expect(ops[1]!.prevHash).toBe(
      await sha256Hex(
        canonicalOplog({
          opId: ops[0]!.opId,
          hlc: ops[0]!.hlc,
          deviceId: ops[0]!.deviceId,
          tableName: ops[0]!.tableName,
          rowId: ops[0]!.rowId,
          op: ops[0]!.op,
          payload: ops[0]!.payload,
          prevHash: ops[0]!.prevHash,
        }),
      ),
    )
  })

  describe('budgets', () => {
    it('starts with no budgets', async () => {
      expect(await repo.listBudgets()).toEqual([])
    })

    it('creates a category budget and lists it', async () => {
      const categories = await repo.listCategories('expense')
      const created = await repo.upsertBudget({
        categoryId: categories[0]!.id,
        amountMinor: 140000,
      })

      expect(created.amountMinor).toBe(140000)
      expect(created.periodType).toBe('month')
      const rows = await repo.listBudgets()
      expect(rows.map((r) => r.id)).toEqual([created.id])
    })

    it('creates an overall budget when categoryId is null', async () => {
      const created = await repo.upsertBudget({ categoryId: null, amountMinor: 600000 })
      expect(created.categoryId).toBeNull()
    })

    it('updates an existing budget in place instead of inserting a duplicate', async () => {
      const created = await repo.upsertBudget({ categoryId: null, amountMinor: 600000 })
      const updated = await repo.upsertBudget({
        id: created.id,
        categoryId: null,
        amountMinor: 700000,
      })

      expect(updated.id).toBe(created.id)
      const rows = await repo.listBudgets()
      expect(rows.length).toBe(1)
      expect(rows[0]!.amountMinor).toBe(700000)
    })

    it('updates the existing budget for a category instead of duplicating it', async () => {
      const categories = await repo.listCategories('expense')
      const first = await repo.upsertBudget({
        categoryId: categories[0]!.id,
        amountMinor: 140000,
      })
      const second = await repo.upsertBudget({
        categoryId: categories[0]!.id,
        amountMinor: 200000,
      })

      expect(second.id).toBe(first.id)
      const rows = await repo.listBudgets()
      expect(rows.length).toBe(1)
      expect(rows[0]!.amountMinor).toBe(200000)
    })

    it('keeps one overall budget no matter how often it is set', async () => {
      await repo.upsertBudget({ categoryId: null, amountMinor: 600000 })
      await repo.upsertBudget({ categoryId: null, amountMinor: 700000 })

      const rows = await repo.listBudgets()
      expect(rows.length).toBe(1)
      expect(rows[0]!.amountMinor).toBe(700000)
    })

    it('keeps per-category budgets independent of the overall budget', async () => {
      const categories = await repo.listCategories('expense')
      await repo.upsertBudget({ categoryId: null, amountMinor: 600000 })
      await repo.upsertBudget({ categoryId: categories[0]!.id, amountMinor: 140000 })
      await repo.upsertBudget({ categoryId: categories[1]!.id, amountMinor: 80000 })

      expect((await repo.listBudgets()).length).toBe(3)
    })

    it('reuses a category budget that was soft-deleted earlier', async () => {
      const categories = await repo.listCategories('expense')
      const created = await repo.upsertBudget({
        categoryId: categories[0]!.id,
        amountMinor: 140000,
      })
      await repo.deleteBudget(created.id)
      await repo.upsertBudget({ categoryId: categories[0]!.id, amountMinor: 90000 })

      const rows = await repo.listBudgets()
      expect(rows.length).toBe(1)
      expect(rows[0]!.amountMinor).toBe(90000)
    })

    it('rejects a non-positive budget amount', async () => {
      await expect(repo.upsertBudget({ categoryId: null, amountMinor: 0 })).rejects.toThrow()
    })

    it('rejects a startDay outside 1-28', async () => {
      await expect(
        repo.upsertBudget({ categoryId: null, amountMinor: 100, startDay: 31 }),
      ).rejects.toThrow()
    })

    it('soft-deletes a budget and hides it from listBudgets', async () => {
      const created = await repo.upsertBudget({ categoryId: null, amountMinor: 600000 })
      await repo.deleteBudget(created.id)
      expect(await repo.listBudgets()).toEqual([])
    })

    it('writes an oplog entry for every budget mutation', async () => {
      const created = await repo.upsertBudget({ categoryId: null, amountMinor: 600000 })
      await repo.deleteBudget(created.id)

      const ops = await db.select().from(oplog).orderBy(asc(oplog.seq))
      expect(ops.map((o) => [o.tableName, o.op])).toEqual([
        ['budget', 'upsert'],
        ['budget', 'delete'],
      ])
    })
  })

  describe('accountBalances', () => {
    it('returns nothing when there are no transactions', async () => {
      expect(await repo.accountBalances()).toEqual([])
    })

    it('nets income against expense per account', async () => {
      const accounts = await repo.listAccounts()
      const expense = await repo.listCategories('expense')
      const income = await repo.listCategories('income')

      await repo.createTxn({
        kind: 'income',
        accountId: accounts[0]!.id,
        categoryId: income[0]!.id,
        amountMinor: 1800000,
      })
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: expense[0]!.id,
        amountMinor: 2300,
      })

      expect(await repo.accountBalances()).toEqual([
        { accountId: accounts[0]!.id, balanceMinor: 1797700 },
      ])
    })

    it('excludes soft-deleted transactions', async () => {
      const accounts = await repo.listAccounts()
      const expense = await repo.listCategories('expense')
      const kept = await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: expense[0]!.id,
        amountMinor: 1000,
      })
      const dropped = await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: expense[0]!.id,
        amountMinor: 9999,
      })
      await repo.softDeleteTxn(dropped.id)

      expect(await repo.accountBalances()).toEqual([
        { accountId: kept.accountId, balanceMinor: -1000 },
      ])
    })
  })

  describe('countTxns', () => {
    it('is zero on a fresh ledger', async () => {
      expect(await repo.countTxns()).toBe(0)
    })

    it('counts live transactions and skips soft-deleted ones', async () => {
      const accounts = await repo.listAccounts()
      const categories = await repo.listCategories('expense')
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 100,
      })
      const dropped = await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 200,
      })
      await repo.softDeleteTxn(dropped.id)

      expect(await repo.countTxns()).toBe(1)
    })
  })
})