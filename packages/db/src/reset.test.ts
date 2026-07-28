import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_SQL } from './bootstrap-sql'
import { createEventLog } from './events'
import { createPrefsStore } from './prefs'
import { createRepository } from './repository'
import { createLedgerReset } from './reset'
import { createRestorer } from './restore'
import { account, budget, event, oplog, schema, settings, txn } from './schema'
import { seedIfEmpty } from './seed'

function openTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(BOOTSTRAP_SQL)
  return drizzle(sqlite, { schema })
}

describe('createLedgerReset', () => {
  let db: ReturnType<typeof openTestDb>
  let repo: ReturnType<typeof createRepository>
  let reset: ReturnType<typeof createLedgerReset>

  /** Puts real user data in the ledger so the clear has something to remove. */
  async function seedUserData() {
    const accounts = await repo.listAccounts()
    const categories = await repo.listCategories('expense')
    await repo.createTxn({
      kind: 'expense',
      accountId: accounts[0]!.id,
      categoryId: categories[0]!.id,
      amountMinor: 2350,
      note: '午饭',
    })
    await repo.upsertBudget({ categoryId: categories[0]!.id, amountMinor: 100_000 })
  }

  beforeEach(async () => {
    db = openTestDb()
    await seedIfEmpty(db)
    repo = createRepository(db, 'test-device')
    reset = createLedgerReset(db)
  })

  describe('what it removes', () => {
    it('removes every transaction and budget', async () => {
      await seedUserData()

      await reset.clearLedger()

      expect(await db.select().from(txn)).toHaveLength(0)
      expect(await db.select().from(budget)).toHaveLength(0)
    })

    it('removes the oplog, which holds the amounts and notes verbatim', async () => {
      // Leaving it behind would mean「清空本机账本」did not actually delete the
      // data: every payload carries the full row, notes included.
      await seedUserData()
      expect(await db.select().from(oplog)).not.toHaveLength(0)

      await reset.clearLedger()

      expect(await db.select().from(oplog)).toHaveLength(0)
    })

    it('removes user-created accounts and categories', async () => {
      await db.insert(account).values({
        id: 'custom-acc',
        name: '我的信用卡',
        type: 'credit',
        currency: 'CNY',
        icon: null,
        sortOrder: 1,
        archivedAt: null,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
      })

      await reset.clearLedger()

      const names = (await db.select().from(account)).map((row) => row.name)
      expect(names).not.toContain('我的信用卡')
    })

    it('removes soft-deleted rows too', async () => {
      await seedUserData()
      const [existing] = await repo.listRecentTxns(1)
      await repo.softDeleteTxn(existing!.id)

      await reset.clearLedger()

      expect(await db.select().from(txn)).toHaveLength(0)
    })
  })

  describe('what it restores', () => {
    it('leaves a usable ledger — default account and preset categories', async () => {
      // A fully empty ledger cannot record anything: no account, no category.
      await seedUserData()

      await reset.clearLedger()

      expect(await repo.listAccounts()).toHaveLength(1)
      expect((await repo.listCategories('expense')).length).toBeGreaterThan(5)
    })

    it('allows recording immediately afterwards', async () => {
      await seedUserData()
      await reset.clearLedger()

      const accounts = await repo.listAccounts()
      const categories = await repo.listCategories('expense')
      const created = await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 500,
      })

      expect(created.amountMinor).toBe(500)
      expect(await repo.listRecentTxns()).toHaveLength(1)
    })

    it('starts a fresh oplog chain from genesis', async () => {
      await seedUserData()
      await reset.clearLedger()

      const accounts = await repo.listAccounts()
      const categories = await repo.listCategories('expense')
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: categories[0]!.id,
        amountMinor: 500,
      })

      const rows = await db.select().from(oplog)
      expect(rows).toHaveLength(1)
      expect(rows[0]!.prevHash).toMatch(/^[0-9a-f]{64}$/)
    })
  })

  describe('what it keeps', () => {
    it('keeps currency and payday preferences', async () => {
      // These are settings, not ledger content — losing them would silently
      // reset the accounting month for someone just clearing test data.
      await db.update(settings).set({ baseCurrency: 'USD', startDay: 25 })
      await seedUserData()

      await reset.clearLedger()

      const config = await repo.getSettings()
      expect(config.baseCurrency).toBe('USD')
      expect(config.startDay).toBe(25)
    })

    it('keeps the device id and analytics choice', async () => {
      const prefs = createPrefsStore(db)
      await prefs.update({ analyticsEnabled: false })
      const before = await prefs.read()

      await reset.clearLedger()

      const after = await prefs.read()
      expect(after.deviceId).toBe(before.deviceId)
      expect(after.analyticsEnabled).toBe(false)
    })

    it('keeps telemetry, which has its own opt-out and holds no ledger content', async () => {
      const events = createEventLog(db)
      await events.log({ name: 'app_open', sessionId: 's1' })

      await reset.clearLedger()

      expect(await db.select().from(event)).toHaveLength(1)
    })
  })

  describe('edge cases', () => {
    it('is safe to run on an already-empty ledger', async () => {
      await expect(reset.clearLedger()).resolves.toBeUndefined()
      expect(await repo.listAccounts()).toHaveLength(1)
    })

    it('is idempotent', async () => {
      await seedUserData()

      await reset.clearLedger()
      await reset.clearLedger()

      expect(await db.select().from(txn)).toHaveLength(0)
      expect(await repo.listAccounts()).toHaveLength(1)
    })

    it('leaves the ledger restorable afterwards', async () => {
      // 清空 is the documented way to make room for a 换机 restore.
      await seedUserData()
      expect(await createRestorer(db, 'test-device').canRestore()).toBe(false)

      await reset.clearLedger()

      expect(await createRestorer(db, 'test-device').canRestore()).toBe(true)
    })

    it('does not duplicate presets when categories already exist', async () => {
      await reset.clearLedger()
      const first = (await repo.listCategories()).length

      await reset.clearLedger()

      expect((await repo.listCategories()).length).toBe(first)
    })
  })
})
