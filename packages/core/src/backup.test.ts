import { describe, expect, it } from 'vitest'
import { parseBackup } from './backup'

const TS = 1_700_000_000_000

function account(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    name: '现金',
    type: 'cash',
    currency: 'CNY',
    icon: null,
    sortOrder: 0,
    archivedAt: null,
    createdAt: TS,
    updatedAt: TS,
    deletedAt: null,
    ...overrides,
  }
}

function category(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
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
    ...overrides,
  }
}

function txn(overrides: Record<string, unknown> = {}) {
  return {
    id: 't1',
    kind: 'expense',
    accountId: 'a1',
    categoryId: 'c1',
    amountMinor: 2350,
    currency: 'CNY',
    baseAmountMinor: 2350,
    baseCurrency: 'CNY',
    fxRate: null,
    occurredAt: TS,
    merchant: null,
    note: null,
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
    ...overrides,
  }
}

function budget(overrides: Record<string, unknown> = {}) {
  return {
    id: 'b1',
    categoryId: 'c1',
    periodType: 'month',
    amountMinor: 100_000,
    startDay: 1,
    createdAt: TS,
    updatedAt: TS,
    deletedAt: null,
    ...overrides,
  }
}

function backup(overrides: Record<string, unknown> = {}) {
  return {
    schema_version: 1,
    exported_at: '2026-07-27T10:00:00.000Z',
    accounts: [account()],
    categories: [category()],
    transactions: [txn()],
    budgets: [budget()],
    ...overrides,
  }
}

/** Narrows to the failure branch so `errors` is reachable. */
function errorsOf(input: unknown): string[] {
  const result = parseBackup(input)
  if (result.ok) throw new Error('expected parse to fail')
  return result.errors
}

describe('parseBackup — accepting valid files', () => {
  it('accepts a complete backup', () => {
    const result = parseBackup(backup())

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.backup.accounts).toHaveLength(1)
    expect(result.backup.transactions[0]!.amountMinor).toBe(2350)
    expect(result.backup.budgets[0]!.amountMinor).toBe(100_000)
  })

  it('accepts an empty but well-formed backup', () => {
    const result = parseBackup(
      backup({ accounts: [], categories: [], transactions: [], budgets: [] }),
    )

    expect(result.ok).toBe(true)
  })

  it('accepts an uncategorised transaction', () => {
    expect(parseBackup(backup({ transactions: [txn({ categoryId: null })] })).ok).toBe(true)
  })

  it('accepts an overall budget with a null category', () => {
    expect(parseBackup(backup({ budgets: [budget({ categoryId: null })] })).ok).toBe(true)
  })

  it('preserves soft-deleted rows so a restore is lossless', () => {
    const result = parseBackup(backup({ transactions: [txn({ deletedAt: TS })] }))

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.backup.transactions[0]!.deletedAt).toBe(TS)
  })
})

describe('parseBackup — rejecting malformed files', () => {
  it('rejects a non-object', () => {
    expect(errorsOf('just a string')[0]).toMatch(/JSON 对象/)
    expect(errorsOf(null)[0]).toMatch(/JSON 对象/)
    expect(errorsOf([])[0]).toMatch(/JSON 对象/)
  })

  it('rejects a missing schema_version', () => {
    const input = backup()
    delete (input as Record<string, unknown>).schema_version

    expect(errorsOf(input)[0]).toMatch(/schema_version/)
  })

  it('rejects a newer schema version rather than guessing', () => {
    // Forward compatibility by refusal: a v2 file may carry fields this build
    // would silently drop, turning a restore into partial data loss.
    expect(errorsOf(backup({ schema_version: 2 }))[0]).toMatch(/不支持的备份版本 2/)
  })

  it('names a missing top-level collection', () => {
    const input = backup()
    delete (input as Record<string, unknown>).budgets

    expect(errorsOf(input)).toContain('budgets: 缺少该字段')
  })

  it('rejects a collection that is not an array', () => {
    expect(errorsOf(backup({ transactions: {} }))).toContain('transactions: 必须是数组')
  })

  it('reports the index of a bad row', () => {
    const errors = errorsOf(
      backup({ accounts: [account(), account({ id: 'a2', name: '' })] }),
    )

    expect(errors.some((error) => error.startsWith('accounts[1].name'))).toBe(true)
  })

  it('collects several problems in one pass', () => {
    const errors = errorsOf(
      backup({
        accounts: [account({ name: '' })],
        categories: [category({ kind: 'nonsense' })],
      }),
    )

    expect(errors.length).toBeGreaterThan(1)
  })
})

describe('parseBackup — data integrity', () => {
  it('rejects a transaction pointing at a missing account', () => {
    // No FK constraints in the Phase 0 schema: an orphan would restore fine
    // and then show up as a txn belonging to no account.
    const errors = errorsOf(backup({ transactions: [txn({ accountId: 'ghost' })] }))

    expect(errors).toContain('transactions[0].accountId: 找不到对应账户 ghost')
  })

  it('rejects a transaction pointing at a missing category', () => {
    const errors = errorsOf(backup({ transactions: [txn({ categoryId: 'ghost' })] }))

    expect(errors).toContain('transactions[0].categoryId: 找不到对应分类 ghost')
  })

  it('rejects a budget pointing at a missing category', () => {
    const errors = errorsOf(backup({ budgets: [budget({ categoryId: 'ghost' })] }))

    expect(errors).toContain('budgets[0].categoryId: 找不到对应分类 ghost')
  })

  it('rejects duplicate ids, which would collapse on insert', () => {
    const errors = errorsOf(backup({ accounts: [account(), account()] }))

    expect(errors).toContain('accounts: id 重复：a1')
  })

  it('rejects duplicate category slugs, which violate the UNIQUE index', () => {
    const errors = errorsOf(
      backup({ categories: [category(), category({ id: 'c2' })] }),
    )

    expect(errors).toContain('categories: slug 重复')
  })
})

describe('parseBackup — field validation', () => {
  it('rejects a non-integer amount', () => {
    expect(errorsOf(backup({ transactions: [txn({ amountMinor: 23.5 })] }))).toContain(
      'transactions[0].amountMinor: 必须是整数',
    )
  })

  it('rejects a non-positive amount', () => {
    expect(errorsOf(backup({ transactions: [txn({ amountMinor: 0 })] }))).toContain(
      'transactions[0].amountMinor: 金额必须为正',
    )
  })

  it('rejects an unknown transaction kind', () => {
    expect(errorsOf(backup({ transactions: [txn({ kind: 'teleport' })] }))).toContain(
      'transactions[0].kind: 未知账目类型「teleport」',
    )
  })

  it('rejects an unknown category kind', () => {
    expect(errorsOf(backup({ categories: [category({ kind: 'both' })] }))).toContain(
      'categories[0].kind: 未知分类类型「both」',
    )
  })

  it('rejects a startDay outside 1–28', () => {
    // Day 29–31 does not exist every month; the repository rejects it too.
    expect(errorsOf(backup({ budgets: [budget({ startDay: 31 })] }))).toContain(
      'budgets[0].startDay: 必须在 1–28 之间',
    )
  })

  it('rejects a missing timestamp', () => {
    const row = txn()
    delete (row as Record<string, unknown>).createdAt

    expect(errorsOf(backup({ transactions: [row] }))).toContain(
      'transactions[0].createdAt: 必须是整数',
    )
  })

  it('caps the error list so a badly corrupt file does not flood the UI', () => {
    const many = Array.from({ length: 100 }, (_, i) => account({ id: `a${i}`, name: '' }))

    expect(errorsOf(backup({ accounts: many })).length).toBeLessThanOrEqual(20)
  })
})
