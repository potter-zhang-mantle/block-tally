import { isInWindow, periodWindow, type PeriodWindow } from './period'
import type { BudgetRow, LedgerTxn } from './types'

function activeTxns(txns: LedgerTxn[]): LedgerTxn[] {
  return txns.filter((t) => !t.deletedAt)
}

function windowTxns(txns: LedgerTxn[], window: PeriodWindow): LedgerTxn[] {
  return activeTxns(txns).filter((t) => isInWindow(t.occurredAt, window))
}

export interface RangeSummary {
  income: number
  expense: number
  net: number
}

export interface CategoryTotal {
  categoryId: string
  total: number
  /** Share of the window's total for the same kind, 0–1. */
  ratio: number
}

/**
 * Income/expense totals over any window. The month-scoped helpers below
 * delegate here so a monthly and a yearly report can never disagree.
 */
export function summarizeWindow(txns: LedgerTxn[], window: PeriodWindow): RangeSummary {
  let income = 0
  let expense = 0

  for (const txn of windowTxns(txns, window)) {
    if (txn.kind === 'income') income += txn.baseAmountMinor
    else if (txn.kind === 'expense') expense += txn.baseAmountMinor
  }

  return { income, expense, net: income - expense }
}

/** Per-category totals over any window, ranked by total descending. */
export function categoryBreakdownInWindow(
  txns: LedgerTxn[],
  window: PeriodWindow,
  kind: 'expense' | 'income',
): CategoryTotal[] {
  const totals = new Map<string, number>()

  for (const txn of windowTxns(txns, window)) {
    if (txn.kind !== kind || !txn.categoryId) continue
    totals.set(txn.categoryId, (totals.get(txn.categoryId) ?? 0) + txn.baseAmountMinor)
  }

  const sum = [...totals.values()].reduce((a, b) => a + b, 0)
  return [...totals.entries()]
    .map(([categoryId, total]) => ({
      categoryId,
      total,
      ratio: sum === 0 ? 0 : total / sum,
    }))
    .sort((a, b) => b.total - a.total)
}

export function monthlySummary(
  txns: LedgerTxn[],
  params: { monthDate: Date; startDay?: number },
): RangeSummary & { window: PeriodWindow } {
  const window = periodWindow(params.startDay ?? 1, params.monthDate)
  return { ...summarizeWindow(txns, window), window }
}

export function categoryBreakdown(
  txns: LedgerTxn[],
  params: { monthDate: Date; kind: 'expense' | 'income'; startDay?: number },
): CategoryTotal[] {
  const window = periodWindow(params.startDay ?? 1, params.monthDate)
  return categoryBreakdownInWindow(txns, window, params.kind)
}

export function budgetProgress(
  txns: LedgerTxn[],
  budgets: BudgetRow[],
  params: { monthDate: Date },
): Array<{
  budgetId: string
  categoryId: string | null
  spent: number
  limit: number
  ratio: number
}> {
  return budgets.map((budget) => {
    const window = periodWindow(budget.startDay, params.monthDate)
    let spent = 0
    for (const txn of windowTxns(txns, window)) {
      if (txn.kind !== 'expense') continue
      if (budget.categoryId === null || txn.categoryId === budget.categoryId)
        spent += txn.baseAmountMinor
    }
    return {
      budgetId: budget.id,
      categoryId: budget.categoryId,
      spent,
      limit: budget.amountMinor,
      ratio: budget.amountMinor === 0 ? 0 : spent / budget.amountMinor,
    }
  })
}

export function trend(
  txns: LedgerTxn[],
  params: { months: number; endDate?: Date; startDay?: number },
): Array<{ month: string; income: number; expense: number }> {
  const endDate = params.endDate ?? new Date()
  const startDay = params.startDay ?? 1
  const result: Array<{ month: string; income: number; expense: number }> = []

  for (let i = params.months - 1; i >= 0; i -= 1) {
    const d = new Date(endDate.getFullYear(), endDate.getMonth() - i, 15)
    const summary = monthlySummary(txns, { monthDate: d, startDay })
    result.push({
      month: summary.window.label,
      income: summary.income,
      expense: summary.expense,
    })
  }

  return result
}
