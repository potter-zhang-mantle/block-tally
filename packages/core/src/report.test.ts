import { describe, expect, it } from 'vitest'
import { periodWindow } from './period'
import {
  categoryBreakdown,
  categoryBreakdownInWindow,
  monthlySummary,
  summarizeWindow,
} from './report'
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

describe('summarizeWindow', () => {
  function txn(
    id: string,
    kind: LedgerTxn['kind'],
    minor: number,
    occurredAt: number,
    categoryId: string | null = 'food',
  ): LedgerTxn {
    return {
      id,
      kind,
      accountId: 'a',
      categoryId,
      amountMinor: minor,
      currency: 'CNY',
      baseAmountMinor: minor,
      baseCurrency: 'CNY',
      occurredAt,
      status: 'confirmed',
      deletedAt: null,
    }
  }

  const window = {
    startMs: new Date(2026, 0, 1).getTime(),
    endMs: new Date(2027, 0, 1).getTime(),
    label: '2026',
  }

  it('spans an arbitrary window, not just one month', () => {
    const txns = [
      txn('a', 'expense', 1000, new Date(2026, 1, 5).getTime()),
      txn('b', 'expense', 2000, new Date(2026, 8, 5).getTime()),
      txn('c', 'income', 9000, new Date(2026, 4, 5).getTime()),
    ]

    expect(summarizeWindow(txns, window)).toEqual({ income: 9000, expense: 3000, net: 6000 })
  })

  it('excludes transactions outside the window and soft-deleted rows', () => {
    const deleted = txn('d', 'expense', 5000, new Date(2026, 3, 1).getTime())
    const txns = [
      txn('a', 'expense', 1000, new Date(2025, 11, 31).getTime()),
      txn('b', 'expense', 2000, new Date(2027, 0, 1).getTime()),
      { ...deleted, deletedAt: 1 },
    ]

    expect(summarizeWindow(txns, window)).toEqual({ income: 0, expense: 0, net: 0 })
  })

  it('agrees with monthlySummary over the same month', () => {
    const txns = [
      txn('a', 'expense', 2300, new Date(2026, 6, 10).getTime()),
      txn('b', 'income', 5000, new Date(2026, 6, 20).getTime()),
    ]
    const monthly = monthlySummary(txns, { monthDate: new Date(2026, 6, 15) })

    expect(summarizeWindow(txns, monthly.window)).toEqual({
      income: monthly.income,
      expense: monthly.expense,
      net: monthly.net,
    })
  })
})

describe('categoryBreakdownInWindow', () => {
  function expense(id: string, minor: number, occurredAt: number, categoryId: string): LedgerTxn {
    return {
      id,
      kind: 'expense',
      accountId: 'a',
      categoryId,
      amountMinor: minor,
      currency: 'CNY',
      baseAmountMinor: minor,
      baseCurrency: 'CNY',
      occurredAt,
      status: 'confirmed',
      deletedAt: null,
    }
  }

  const window = {
    startMs: new Date(2026, 0, 1).getTime(),
    endMs: new Date(2027, 0, 1).getTime(),
    label: '2026',
  }

  it('aggregates across every month in the window, ranked by total', () => {
    const rows = categoryBreakdownInWindow(
      [
        expense('a', 1000, new Date(2026, 1, 1).getTime(), 'food'),
        expense('b', 3000, new Date(2026, 9, 1).getTime(), 'food'),
        expense('c', 2000, new Date(2026, 5, 1).getTime(), 'rent'),
      ],
      window,
      'expense',
    )

    expect(rows.map((r) => [r.categoryId, r.total])).toEqual([
      ['food', 4000],
      ['rent', 2000],
    ])
    expect(rows[0]!.ratio).toBeCloseTo(4000 / 6000)
  })

  it('returns an empty list when nothing falls in the window', () => {
    expect(
      categoryBreakdownInWindow(
        [expense('a', 1000, new Date(2025, 1, 1).getTime(), 'food')],
        window,
        'expense',
      ),
    ).toEqual([])
  })
})
