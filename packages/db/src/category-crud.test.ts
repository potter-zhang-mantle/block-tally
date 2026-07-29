import Database from 'better-sqlite3'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_SQL } from './bootstrap-sql'
import { createRepository } from './repository'
import { category, oplog, schema } from './schema'
import { seedIfEmpty } from './seed'

function openTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(BOOTSTRAP_SQL)
  return drizzle(sqlite, { schema })
}

describe('category CRUD', () => {
  let db: ReturnType<typeof openTestDb>
  let repo: ReturnType<typeof createRepository>

  beforeEach(async () => {
    db = openTestDb()
    await seedIfEmpty(db)
    repo = createRepository(db, 'test-device')
  })

  describe('createCategory', () => {
    it('creates a custom expense category', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      expect(created.name).toBe('宠物')
      expect(created.kind).toBe('expense')
      expect(created.isSystem).toBe(0)
      expect(created.hiddenAt).toBeNull()
    })

    it('appears in the picker list for its kind only', async () => {
      await repo.createCategory({ name: '宠物', kind: 'expense' })

      const expense = await repo.listCategories('expense')
      const income = await repo.listCategories('income')
      expect(expense.some((row) => row.name === '宠物')).toBe(true)
      expect(income.some((row) => row.name === '宠物')).toBe(false)
    })

    it('generates a unique slug that cannot collide with a preset', async () => {
      // Preset slugs are the AI/rules vocabulary (TRD-01); a user-created row
      // must never occupy one, or Phase 0.5 classification would map to it.
      const a = await repo.createCategory({ name: '宠物', kind: 'expense' })
      const b = await repo.createCategory({ name: '园艺', kind: 'expense' })

      expect(a.slug).not.toBe(b.slug)
      expect(a.slug.startsWith('custom.')).toBe(true)
      const presets = (await repo.listCategories()).filter((row) => row.isSystem === 1)
      expect(presets.some((row) => row.slug === a.slug)).toBe(false)
    })

    it('sorts new categories after the presets', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })
      const presetMax = Math.max(
        ...(await repo.listCategories('expense'))
          .filter((row) => row.isSystem === 1)
          .map((row) => row.sortOrder),
      )

      expect(created.sortOrder).toBeGreaterThan(presetMax)
    })

    it('trims whitespace', async () => {
      const created = await repo.createCategory({ name: '  宠物  ', kind: 'expense' })

      expect(created.name).toBe('宠物')
    })

    it('rejects an empty name', async () => {
      await expect(repo.createCategory({ name: '   ', kind: 'expense' })).rejects.toThrow(
        /名称/,
      )
    })

    it('rejects a duplicate name within the same kind', async () => {
      await repo.createCategory({ name: '宠物', kind: 'expense' })

      await expect(repo.createCategory({ name: '宠物', kind: 'expense' })).rejects.toThrow(
        /已有/,
      )
    })

    it('allows the same name across kinds', async () => {
      // 「其他」 legitimately exists on both sides.
      await repo.createCategory({ name: '临时', kind: 'expense' })

      await expect(
        repo.createCategory({ name: '临时', kind: 'income' }),
      ).resolves.toBeDefined()
    })

    it('appends an oplog entry', async () => {
      const before = (await db.select().from(oplog)).length

      await repo.createCategory({ name: '宠物', kind: 'expense' })

      const rows = await db.select().from(oplog)
      expect(rows.length).toBe(before + 1)
      expect(rows[rows.length - 1]!.tableName).toBe('category')
    })
  })

  describe('renameCategory', () => {
    it('renames a custom category', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      const renamed = await repo.renameCategory(created.id, '猫粮')

      expect(renamed.name).toBe('猫粮')
    })

    it('renames a preset — the display name is the user own business', async () => {
      // The slug stays put, so AI/rules mapping is unaffected by a rename.
      const [preset] = (await repo.listCategories('expense')).filter(
        (row) => row.isSystem === 1,
      )

      const renamed = await repo.renameCategory(preset!.id, '吃饭')

      expect(renamed.name).toBe('吃饭')
      expect(renamed.slug).toBe(preset!.slug)
      expect(renamed.isSystem).toBe(1)
    })

    it('rejects an empty name', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      await expect(repo.renameCategory(created.id, '  ')).rejects.toThrow(/名称/)
    })

    it('rejects a name already used in the same kind', async () => {
      await repo.createCategory({ name: '宠物', kind: 'expense' })
      const other = await repo.createCategory({ name: '园艺', kind: 'expense' })

      await expect(repo.renameCategory(other.id, '宠物')).rejects.toThrow(/已有/)
    })

    it('allows renaming to its own current name', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      await expect(repo.renameCategory(created.id, '宠物')).resolves.toBeDefined()
    })

    it('throws for a missing id', async () => {
      await expect(repo.renameCategory('ghost', '宠物')).rejects.toThrow(/找不到/)
    })
  })

  describe('setCategoryHidden', () => {
    it('hides a preset without deleting it', async () => {
      const [preset] = await repo.listCategories('expense')

      await repo.setCategoryHidden(preset!.id, true)

      const visible = await repo.listCategories('expense')
      expect(visible.some((row) => row.id === preset!.id)).toBe(false)
      // Still on disk: existing txns keep resolving their category name.
      const rows = await db.select().from(category).where(eq(category.id, preset!.id))
      expect(rows).toHaveLength(1)
    })

    it('unhides', async () => {
      const [preset] = await repo.listCategories('expense')
      await repo.setCategoryHidden(preset!.id, true)

      await repo.setCategoryHidden(preset!.id, false)

      expect((await repo.listCategories('expense')).some((r) => r.id === preset!.id)).toBe(
        true,
      )
    })

    it('keeps hidden categories resolvable for existing transactions', async () => {
      // Hiding must not orphan history — the ledger list still needs the name.
      const accounts = await repo.listAccounts()
      const [preset] = await repo.listCategories('expense')
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: preset!.id,
        amountMinor: 1000,
      })

      await repo.setCategoryHidden(preset!.id, true)

      const all = await repo.listCategoriesIncludingHidden()
      expect(all.some((row) => row.id === preset!.id)).toBe(true)
    })
  })

  describe('deleteCategory', () => {
    it('deletes an unused custom category', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      await repo.deleteCategory(created.id)

      expect((await repo.listCategories()).some((row) => row.id === created.id)).toBe(false)
    })

    it('refuses to delete a preset — hide it instead', async () => {
      // Preset slugs are the classification vocabulary; deleting one would
      // break Phase 0.5 mapping and cannot be undone from the UI.
      const [preset] = await repo.listCategories('expense')

      await expect(repo.deleteCategory(preset!.id)).rejects.toThrow(/预设/)
    })

    it('refuses to delete a category that has transactions', async () => {
      // Deleting it would leave those txns pointing at nothing: the ledger row
      // and the report would both render 未分类 with no way back.
      const accounts = await repo.listAccounts()
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: created.id,
        amountMinor: 1000,
      })

      await expect(repo.deleteCategory(created.id)).rejects.toThrow(/笔账目/)
    })

    it('counts soft-deleted transactions as usage', async () => {
      // A soft-deleted txn still lives in the oplog and can come back.
      const accounts = await repo.listAccounts()
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })
      const txnRow = await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: created.id,
        amountMinor: 1000,
      })
      await repo.softDeleteTxn(txnRow.id)

      await expect(repo.deleteCategory(created.id)).rejects.toThrow(/笔账目/)
    })

    it('refuses to delete a category that a budget points at', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })
      await repo.upsertBudget({ categoryId: created.id, amountMinor: 50_000 })

      await expect(repo.deleteCategory(created.id)).rejects.toThrow(/预算/)
    })

    it('throws for a missing id', async () => {
      await expect(repo.deleteCategory('ghost')).rejects.toThrow(/找不到/)
    })

    it('appends a delete oplog entry', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      await repo.deleteCategory(created.id)

      const rows = await db.select().from(oplog)
      const last = rows[rows.length - 1]!
      expect(last.tableName).toBe('category')
      expect(last.op).toBe('delete')
    })
  })

  describe('countTxnsForCategory', () => {
    it('counts live and soft-deleted transactions', async () => {
      const accounts = await repo.listAccounts()
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })
      const a = await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: created.id,
        amountMinor: 100,
      })
      await repo.createTxn({
        kind: 'expense',
        accountId: accounts[0]!.id,
        categoryId: created.id,
        amountMinor: 200,
      })
      await repo.softDeleteTxn(a.id)

      expect(await repo.countTxnsForCategory(created.id)).toBe(2)
    })

    it('is zero for an unused category', async () => {
      const created = await repo.createCategory({ name: '宠物', kind: 'expense' })

      expect(await repo.countTxnsForCategory(created.id)).toBe(0)
    })
  })
})
