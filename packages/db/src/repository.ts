import {
  assertPositiveMinor,
  type CategoryKind,
  type TxnKind,
  type TxnSource,
} from '@blocktally/core'
import { and, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm'
import { createId, nowMs } from './id'
import { buildHlc, genesisHash, hashOplogRow, type OplogInsert } from './oplog-chain'
import type { AppDatabase } from './seed'
import { account, budget, category, oplog, settings, txn } from './schema'

/** Accounting periods are payday-driven; day 29–31 does not exist every month. */
const MIN_START_DAY = 1
const MAX_START_DAY = 28

/** Kinds that move money in or out of an account. `transfer` nets to zero. */
const BALANCE_KINDS = ['income', 'expense'] as const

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

export interface UpsertBudgetInput {
  /** Omit to create; pass an existing id to update in place. */
  id?: string
  /** `null` means the overall monthly budget rather than a per-category one. */
  categoryId: string | null
  amountMinor: number
  startDay?: number
}

export interface AccountBalance {
  accountId: string
  balanceMinor: number
}

export interface CreateCategoryInput {
  name: string
  kind: CategoryKind
}

export interface LedgerRepository {
  listAccounts: () => Promise<Array<typeof account.$inferSelect>>
  listCategories: (kind?: 'expense' | 'income') => Promise<Array<typeof category.$inferSelect>>
  /** Includes hidden rows, so existing txns can still resolve their name. */
  listCategoriesIncludingHidden: () => Promise<Array<typeof category.$inferSelect>>
  createCategory: (input: CreateCategoryInput) => Promise<typeof category.$inferSelect>
  renameCategory: (id: string, name: string) => Promise<typeof category.$inferSelect>
  setCategoryHidden: (id: string, hidden: boolean) => Promise<void>
  /** Rejects presets and anything still referenced. Prefer hiding. */
  deleteCategory: (id: string) => Promise<void>
  /** Live + soft-deleted; a soft-deleted txn can still come back. */
  countTxnsForCategory: (id: string) => Promise<number>
  listRecentTxns: (limit?: number) => Promise<Array<typeof txn.$inferSelect>>
  listTxnsInRange: (startMs: number, endMs: number) => Promise<Array<typeof txn.$inferSelect>>
  getTxn: (id: string) => Promise<typeof txn.$inferSelect | null>
  createTxn: (input: CreateTxnInput) => Promise<typeof txn.$inferSelect>
  softDeleteTxn: (id: string) => Promise<void>
  listBudgets: () => Promise<Array<typeof budget.$inferSelect>>
  upsertBudget: (input: UpsertBudgetInput) => Promise<typeof budget.$inferSelect>
  deleteBudget: (id: string) => Promise<void>
  /** Live row count. Cheaper than fetching every row to measure the ledger. */
  countTxns: () => Promise<number>
  accountBalances: () => Promise<AccountBalance[]>
  getSettings: () => Promise<typeof settings.$inferSelect>
  exportSnapshot: () => Promise<{
    schema_version: 1
    exported_at: string
    accounts: Array<typeof account.$inferSelect>
    categories: Array<typeof category.$inferSelect>
    transactions: Array<typeof txn.$inferSelect>
    budgets: Array<typeof budget.$inferSelect>
  }>
}

function runTransaction(db: AppDatabase, fn: (tx: AppDatabase) => void): void {
  db.transaction((tx) => {
    fn(tx as unknown as AppDatabase)
  })
}

export function createRepository(db: AppDatabase, deviceId = 'local-dev'): LedgerRepository {
  let hlcCounter = 0

  async function findBudgetById(id: string) {
    const rows = await db
      .select()
      .from(budget)
      .where(and(eq(budget.id, id), isNull(budget.deletedAt)))
      .limit(1)
    return rows[0]
  }

  async function findCategoryById(id: string) {
    const rows = await db
      .select()
      .from(category)
      .where(and(eq(category.id, id), isNull(category.deletedAt)))
      .limit(1)
    return rows[0]
  }

  /**
   * Names must be unique per kind, not globally: 「其他」 legitimately exists on
   * both the expense and income side. Hidden rows still count — a duplicate
   * name would be confusing the moment the hidden one is restored.
   */
  async function assertNameFree(
    name: string,
    kind: CategoryKind,
    exceptId: string | null,
  ): Promise<void> {
    const rows = await db
      .select()
      .from(category)
      .where(and(eq(category.kind, kind), isNull(category.deletedAt)))
    const clash = rows.some((row) => row.name === name && row.id !== exceptId)
    if (clash) throw new Error(`已有同名分类「${name}」`)
  }

  /** New categories land after the presets in the picker. */
  async function nextCategorySortOrder(kind: CategoryKind): Promise<number> {
    const rows = await db
      .select({ max: sql<number>`coalesce(max(${category.sortOrder}), 0)` })
      .from(category)
      .where(and(eq(category.kind, kind), isNull(category.deletedAt)))
    return (rows[0]?.max ?? 0) + 10
  }

  /** The live budget owning this category, or the overall one when `null`. */
  async function findLiveBudgetForCategory(categoryId: string | null) {
    const rows = await db
      .select()
      .from(budget)
      .where(
        and(
          isNull(budget.deletedAt),
          categoryId === null
            ? isNull(budget.categoryId)
            : eq(budget.categoryId, categoryId),
        ),
      )
      .limit(1)
    return rows[0]
  }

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
    if (!last) return genesisHash(deviceId)
    return hashOplogRow({
      opId: last.opId,
      hlc: last.hlc,
      deviceId: last.deviceId,
      tableName: last.tableName,
      rowId: last.rowId,
      op: last.op as 'upsert' | 'delete',
      payload: last.payload,
      prevHash: last.prevHash,
    })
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
      hlc: buildHlc(deviceId, hlcCounter, nowMs()),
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

    async listCategoriesIncludingHidden() {
      return db
        .select()
        .from(category)
        .where(isNull(category.deletedAt))
        .orderBy(category.sortOrder)
    },

    async createCategory(input) {
      const name = input.name.trim()
      if (name.length === 0) throw new Error('分类名称不能为空')
      await assertNameFree(name, input.kind, null)

      const ts = nowMs()
      const id = createId()
      const row = {
        id,
        parentId: null,
        name,
        kind: input.kind,
        // Preset slugs are the AI/rules vocabulary (TRD-01 §7). A user-created
        // row must never occupy one, so it gets its own namespace.
        slug: `custom.${id}`,
        icon: null,
        isSystem: 0,
        hiddenAt: null,
        sortOrder: await nextCategorySortOrder(input.kind),
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      }

      const opRow = await buildOplogRow({
        tableName: 'category',
        rowId: id,
        op: 'upsert',
        payload: { ...row, schema_version: 1 },
      })

      runTransaction(db, (tx) => {
        tx.insert(category).values(row).run()
        tx.insert(oplog).values(opRow).run()
      })

      return row
    },

    async renameCategory(id, name) {
      const trimmed = name.trim()
      if (trimmed.length === 0) throw new Error('分类名称不能为空')

      const existing = await findCategoryById(id)
      if (!existing) throw new Error(`找不到分类：${id}`)
      await assertNameFree(trimmed, existing.kind as CategoryKind, id)

      const ts = nowMs()
      // Renaming a preset only changes the display name; `slug` stays put so
      // AI/rules classification keeps resolving to the same category.
      const row = { ...existing, name: trimmed, updatedAt: ts }

      const opRow = await buildOplogRow({
        tableName: 'category',
        rowId: id,
        op: 'upsert',
        payload: { ...row, schema_version: 1 },
      })

      runTransaction(db, (tx) => {
        tx.update(category).set({ name: trimmed, updatedAt: ts }).where(eq(category.id, id)).run()
        tx.insert(oplog).values(opRow).run()
      })

      return row
    },

    async setCategoryHidden(id, hidden) {
      const existing = await findCategoryById(id)
      if (!existing) throw new Error(`找不到分类：${id}`)

      const ts = nowMs()
      const hiddenAt = hidden ? ts : null
      const row = { ...existing, hiddenAt, updatedAt: ts }

      const opRow = await buildOplogRow({
        tableName: 'category',
        rowId: id,
        op: 'upsert',
        payload: { ...row, schema_version: 1 },
      })

      runTransaction(db, (tx) => {
        tx.update(category).set({ hiddenAt, updatedAt: ts }).where(eq(category.id, id)).run()
        tx.insert(oplog).values(opRow).run()
      })
    },

    async deleteCategory(id) {
      const existing = await findCategoryById(id)
      if (!existing) throw new Error(`找不到分类：${id}`)

      // Presets carry the classification vocabulary and cannot be re-created
      // from the UI, so hiding is the only reversible option.
      if (existing.isSystem === 1)
        throw new Error('预设分类不能删除，可以隐藏它。')

      const used = await this.countTxnsForCategory(id)
      if (used > 0)
        throw new Error(`还有 ${used} 笔账目用着这个分类，删除会让它们失去归属。可以隐藏它。`)

      const budgets = await db
        .select({ total: sql<number>`count(*)` })
        .from(budget)
        .where(and(eq(budget.categoryId, id), isNull(budget.deletedAt)))
      if ((budgets[0]?.total ?? 0) > 0)
        throw new Error('这个分类还有预算，先删掉预算再删分类。')

      const ts = nowMs()
      const opRow = await buildOplogRow({
        tableName: 'category',
        rowId: id,
        op: 'delete',
        payload: null,
      })

      runTransaction(db, (tx) => {
        tx.update(category).set({ deletedAt: ts, updatedAt: ts }).where(eq(category.id, id)).run()
        tx.insert(oplog).values(opRow).run()
      })
    },

    async countTxnsForCategory(id) {
      // Soft-deleted rows count: they are still in the oplog and can return.
      const rows = await db
        .select({ total: sql<number>`count(*)` })
        .from(txn)
        .where(eq(txn.categoryId, id))
      return rows[0]?.total ?? 0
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

    async listBudgets() {
      return db
        .select()
        .from(budget)
        .where(isNull(budget.deletedAt))
        .orderBy(budget.categoryId)
    },

    async upsertBudget(input) {
      assertPositiveMinor(input.amountMinor)
      const startDay = input.startDay ?? (await this.getSettings()).startDay
      if (
        !Number.isInteger(startDay) ||
        startDay < MIN_START_DAY ||
        startDay > MAX_START_DAY
      )
        throw new Error(
          `budget startDay must be an integer between ${MIN_START_DAY} and ${MAX_START_DAY}`,
        )

      const ts = nowMs()

      // A ledger has at most one live budget per (category, period): the overall
      // budget when categoryId is null, one per category otherwise. Without this
      // lookup a second save inserts a duplicate, and the budget then appears
      // twice in 预算 and 报表 预算执行.
      const existing = input.id
        ? await findBudgetById(input.id)
        : await findLiveBudgetForCategory(input.categoryId)
      if (input.id && !existing) throw new Error(`budget not found: ${input.id}`)

      const row = {
        id: existing?.id ?? createId(),
        categoryId: input.categoryId,
        periodType: existing?.periodType ?? 'month',
        amountMinor: input.amountMinor,
        startDay,
        createdAt: existing?.createdAt ?? ts,
        updatedAt: ts,
        deletedAt: null,
      }

      const opRow = await buildOplogRow({
        tableName: 'budget',
        rowId: row.id,
        op: 'upsert',
        payload: { ...row, schema_version: 1 },
      })

      runTransaction(db, (tx) => {
        if (existing)
          tx.update(budget)
            .set({
              categoryId: row.categoryId,
              amountMinor: row.amountMinor,
              startDay: row.startDay,
              updatedAt: row.updatedAt,
            })
            .where(eq(budget.id, row.id))
            .run()
        else tx.insert(budget).values(row).run()
        tx.insert(oplog).values(opRow).run()
      })

      return row
    },

    async deleteBudget(id) {
      const ts = nowMs()
      const opRow = await buildOplogRow({
        tableName: 'budget',
        rowId: id,
        op: 'delete',
        payload: null,
      })

      runTransaction(db, (tx) => {
        tx.update(budget).set({ deletedAt: ts, updatedAt: ts }).where(eq(budget.id, id)).run()
        tx.insert(oplog).values(opRow).run()
      })
    },

    async countTxns() {
      const rows = await db
        .select({ total: sql<number>`count(*)` })
        .from(txn)
        .where(isNull(txn.deletedAt))
      return rows[0]?.total ?? 0
    },

    async accountBalances() {
      return db
        .select({
          accountId: txn.accountId,
          balanceMinor: sql<number>`sum(case when ${txn.kind} = 'income' then ${txn.baseAmountMinor} else -${txn.baseAmountMinor} end)`,
        })
        .from(txn)
        .where(and(isNull(txn.deletedAt), inArray(txn.kind, [...BALANCE_KINDS])))
        .groupBy(txn.accountId)
    },

    async getSettings() {
      const rows = await db.select().from(settings).where(eq(settings.id, 1)).limit(1)
      const row = rows[0]
      if (!row) throw new Error('settings not seeded')
      return row
    },

    async exportSnapshot() {
      const [accounts, categories, transactions, budgets] = await Promise.all([
        db.select().from(account).where(isNull(account.deletedAt)),
        db.select().from(category).where(isNull(category.deletedAt)),
        db.select().from(txn).where(isNull(txn.deletedAt)),
        db.select().from(budget).where(isNull(budget.deletedAt)),
      ])
      return {
        schema_version: 1 as const,
        exported_at: new Date().toISOString(),
        accounts,
        categories,
        transactions,
        // Required for a lossless round trip (TRD-01 §5). Omitting these made
        // 换机 silently drop every budget the user had set.
        budgets,
      }
    },
  }
}
