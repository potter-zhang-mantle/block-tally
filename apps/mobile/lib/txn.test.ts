import { describe, expect, it } from 'vitest'
import { toLedgerTxn, toLedgerTxns, type TxnRowData } from './txn'

function row(overrides: Partial<TxnRowData> = {}): TxnRowData {
  return {
    id: 't1',
    kind: 'expense',
    accountId: 'a1',
    categoryId: 'c1',
    amountMinor: 2350,
    currency: 'CNY',
    baseAmountMinor: 2350,
    baseCurrency: 'CNY',
    occurredAt: 1_700_000_000_000,
    status: 'confirmed',
    deletedAt: null,
    ...overrides,
  }
}

describe('toLedgerTxn', () => {
  it('carries every field across unchanged', () => {
    expect(toLedgerTxn(row())).toEqual({
      id: 't1',
      kind: 'expense',
      accountId: 'a1',
      categoryId: 'c1',
      amountMinor: 2350,
      currency: 'CNY',
      baseAmountMinor: 2350,
      baseCurrency: 'CNY',
      occurredAt: 1_700_000_000_000,
      status: 'confirmed',
      deletedAt: null,
    })
  })

  it('preserves a null category and a soft-delete stamp', () => {
    const mapped = toLedgerTxn(row({ categoryId: null, deletedAt: 1_700_000_001_000 }))

    expect(mapped.categoryId).toBeNull()
    expect(mapped.deletedAt).toBe(1_700_000_001_000)
  })

  it('keeps base and original amounts separate for foreign-currency rows', () => {
    const mapped = toLedgerTxn(row({ amountMinor: 1000, currency: 'USD', baseAmountMinor: 7200 }))

    expect(mapped.amountMinor).toBe(1000)
    expect(mapped.currency).toBe('USD')
    expect(mapped.baseAmountMinor).toBe(7200)
    expect(mapped.baseCurrency).toBe('CNY')
  })

  it('does not mutate the input row', () => {
    const input = row()
    toLedgerTxn(input)
    expect(input).toEqual(row())
  })
})

describe('toLedgerTxns', () => {
  it('maps in order', () => {
    const mapped = toLedgerTxns([row({ id: 'a' }), row({ id: 'b' })])

    expect(mapped.map((txn) => txn.id)).toEqual(['a', 'b'])
  })

  it('returns an empty array for no rows', () => {
    expect(toLedgerTxns([])).toEqual([])
  })
})
