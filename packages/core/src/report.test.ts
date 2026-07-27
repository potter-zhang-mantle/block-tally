import { describe, expect, it } from 'vitest'
import { periodWindow } from './period'
import { categoryBreakdown, monthlySummary } from './report'
import type { LedgerTxn } from './types'

describe('periodWindow', () => {
  it('uses calendar month when startDay is 1', () => {
    const w = periodWindow(1, new Date(2026, 6, 15))
    expect(w.startMs).toBe(new Date(2026, 6, 1).getTime())
    expect(w.endMs).toBe(new Date(2026, 7, 1).getTime())
    expect(w.label).toBe('2026-07')
  })

  it('shifts window for payday startDay', () => {
    const w = periodWindow(25, new Date(2026, 6, 10))
    expect(w.startMs).toBe(new Date(2026, 5, 25).getTime())
    expect(w.endMs).toBe(new Date(2026, 6, 25).getTime())
  })
})

describe('monthlySummary', () => {
  const txns: LedgerTxn[] = [
    {
      id: '1',
      kind: 'expense',
      accountId: 'a',
      categoryId: 'food',
      amountMinor: 2300,
      currency: 'CNY',
      baseAmountMinor: 2300,
      baseCurrency: 'CNY',
      occurredAt: new Date(2026, 6, 5).getTime(),
      status: 'confirmed',
    },
    {
      id: '2',
      kind: 'income',
      accountId: 'a',
      categoryId: 'salary',
      amountMinor: 1000000,
      currency: 'CNY',
      baseAmountMinor: 1000000,
      baseCurrency: 'CNY',
      occurredAt: new Date(2026, 6, 1).getTime(),
      status: 'confirmed',
    },
    {
      id: '3',
      kind: 'expense',
      accountId: 'a',
      categoryId: 'food',
      amountMinor: 100,
      currency: 'CNY',
      baseAmountMinor: 100,
      baseCurrency: 'CNY',
      occurredAt: new Date(2026, 5, 1).getTime(),
      status: 'confirmed',
    },
  ]

  it('sums income and expense in the month window', () => {
    const summary = monthlySummary(txns, { monthDate: new Date(2026, 6, 15) })
    expect(summary.income).toBe(1000000)
    expect(summary.expense).toBe(2300)
    expect(summary.net).toBe(997700)
  })

  it('breaks down expense by category', () => {
    const rows = categoryBreakdown(txns, {
      monthDate: new Date(2026, 6, 15),
      kind: 'expense',
    })
    expect(rows).toEqual([{ categoryId: 'food', total: 2300, ratio: 1 }])
  })
})
