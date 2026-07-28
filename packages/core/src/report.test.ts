import { describe, expect, it } from 'vitest'
import { periodWindow } from './period'
import {
  budgetProgress,
  categoryBreakdown,
  categoryBreakdownInWindow,
  monthlySummary,
  summarizeWindow,
  trend,
} from './report'
import type { BudgetRow, LedgerTxn } from './types'

/** Shared fixture builder — the per-describe copies predate it. */
function makeTxn(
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

describe('budgetProgress', () => {
  const monthDate = new Date(2026, 6, 15)

  function budget(id: string, categoryId: string | null, minor: number, startDay = 1): BudgetRow {
    return { id, categoryId, amountMinor: minor, startDay }
  }

  it('counts only the budgeted category', () => {
    const txns = [
      makeTxn('a', 'expense', 3000, new Date(2026, 6, 5).getTime(), 'food'),
      makeTxn('b', 'expense', 8000, new Date(2026, 6, 6).getTime(), 'rent'),
    ]

    const [row] = budgetProgress(txns, [budget('b1', 'food', 10_000)], { monthDate })

    expect(row).toEqual({
      budgetId: 'b1',
      categoryId: 'food',
      spent: 3000,
      limit: 10_000,
      ratio: 0.3,
    })
  })

  it('counts every expense for the overall budget', () => {
    const txns = [
      makeTxn('a', 'expense', 3000, new Date(2026, 6, 5).getTime(), 'food'),
      makeTxn('b', 'expense', 8000, new Date(2026, 6, 6).getTime(), 'rent'),
    ]

    const [row] = budgetProgress(txns, [budget('b1', null, 20_000)], { monthDate })

    expect(row!.spent).toBe(11_000)
  })

  it('ignores income and soft-deleted rows', () => {
    const txns = [
      makeTxn('a', 'income', 500_000, new Date(2026, 6, 5).getTime(), 'salary'),
      { ...makeTxn('b', 'expense', 9000, new Date(2026, 6, 6).getTime(), 'food'), deletedAt: 1 },
    ]

    const [row] = budgetProgress(txns, [budget('b1', null, 10_000)], { monthDate })

    expect(row!.spent).toBe(0)
  })

  it('excludes spending outside the budget window', () => {
    const txns = [makeTxn('a', 'expense', 4000, new Date(2026, 5, 20).getTime(), 'food')]

    const [row] = budgetProgress(txns, [budget('b1', 'food', 10_000)], { monthDate })

    expect(row!.spent).toBe(0)
  })

  it('uses each budget own startDay, not a shared one', () => {
    // 6-25 falls inside a payday window starting on the 25th, but outside a
    // calendar-month window for July.
    const txns = [makeTxn('a', 'expense', 4000, new Date(2026, 5, 26).getTime(), 'food')]

    const rows = budgetProgress(
      txns,
      [budget('calendar', 'food', 10_000, 1), budget('payday', 'food', 10_000, 25)],
      { monthDate },
    )

    expect(rows.map((row) => row.spent)).toEqual([0, 4000])
  })

  it('reports ratio 0 for a zero limit instead of dividing by zero', () => {
    const txns = [makeTxn('a', 'expense', 4000, new Date(2026, 6, 5).getTime(), 'food')]

    const [row] = budgetProgress(txns, [budget('b1', 'food', 0)], { monthDate })

    expect(row!.ratio).toBe(0)
    expect(Number.isFinite(row!.ratio)).toBe(true)
  })

  it('returns an empty list when no budgets are set', () => {
    expect(budgetProgress([], [], { monthDate })).toEqual([])
  })
})

describe('trend', () => {
  const endDate = new Date(2026, 6, 15)

  it('returns one entry per month, oldest first, ending on the current month', () => {
    const rows = trend([], { months: 6, endDate })

    expect(rows).toHaveLength(6)
    expect(rows.map((row) => row.month)).toEqual([
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
    ])
  })

  it('attributes each txn to its own month', () => {
    const txns = [
      makeTxn('a', 'expense', 1000, new Date(2026, 4, 3).getTime()),
      makeTxn('b', 'income', 7000, new Date(2026, 6, 3).getTime()),
    ]

    const rows = trend(txns, { months: 3, endDate })

    expect(rows).toEqual([
      { month: '2026-05', income: 0, expense: 1000 },
      { month: '2026-06', income: 0, expense: 0 },
      { month: '2026-07', income: 7000, expense: 0 },
    ])
  })

  it('crosses a year boundary', () => {
    const rows = trend([], { months: 3, endDate: new Date(2026, 1, 10) })

    expect(rows.map((row) => row.month)).toEqual(['2025-12', '2026-01', '2026-02'])
  })

  it('honours a payday startDay', () => {
    // With startDay 25, spending on 7-24 still belongs to the 2026-07 window
    // that opened on 6-25.
    const txns = [makeTxn('a', 'expense', 2500, new Date(2026, 6, 24).getTime())]

    const rows = trend(txns, { months: 2, endDate, startDay: 25 })

    expect(rows[1]!.expense).toBe(2500)
  })

  it('returns zeroed months for an empty ledger', () => {
    const rows = trend([], { months: 2, endDate })

    expect(rows.every((row) => row.income === 0 && row.expense === 0)).toBe(true)
  })
})
