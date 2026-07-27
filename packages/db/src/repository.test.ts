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
})
