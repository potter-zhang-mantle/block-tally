import { useRepository } from '@/lib/repository-context'
import { canRestore } from '@/lib/restore'
import { periodWindow, type PeriodWindow } from '@blocktally/core'
import { useQuery } from '@tanstack/react-query'

/** Every mutation invalidates this prefix; keep list keys underneath it. */
export const TXN_QUERY_KEY = ['txns'] as const

const DEFAULT_START_DAY = 1

export function useSettings() {
  const repo = useRepository()
  return useQuery({ queryKey: ['settings'], queryFn: () => repo.getSettings() })
}

export function useCategories(kind?: 'expense' | 'income') {
  const repo = useRepository()
  return useQuery({
    queryKey: ['categories', kind ?? 'all'],
    queryFn: () => repo.listCategories(kind),
  })
}

/** Includes hidden rows — 分类管理 needs to show and restore them. */
export function useCategoriesIncludingHidden() {
  const repo = useRepository()
  return useQuery({
    queryKey: ['categories', 'all-including-hidden'],
    queryFn: () => repo.listCategoriesIncludingHidden(),
  })
}

/**
 * How many txns reference a category. Drives whether 删除 is offered at all;
 * the repository rejects it regardless, this just avoids a doomed button.
 */
export function useCategoryCount(categoryId: string | null) {
  const repo = useRepository()
  return useQuery({
    queryKey: ['categories', 'usage', categoryId],
    queryFn: () => (categoryId ? repo.countTxnsForCategory(categoryId) : 0),
    enabled: categoryId !== null,
  })
}

export function useAccounts() {
  const repo = useRepository()
  return useQuery({ queryKey: ['accounts'], queryFn: () => repo.listAccounts() })
}

export function useBudgets() {
  const repo = useRepository()
  return useQuery({ queryKey: ['budgets'], queryFn: () => repo.listBudgets() })
}

export function useAccountBalances() {
  const repo = useRepository()
  return useQuery({ queryKey: ['accounts', 'balances'], queryFn: () => repo.accountBalances() })
}

/**
 * The accounting window the whole app reads from. Driven by `settings.startDay`
 * so a payday-aligned month (§06 screen 09) works everywhere at once.
 */
export function useLedgerPeriod(): { startDay: number; window: PeriodWindow } {
  const settingsQuery = useSettings()
  const startDay = settingsQuery.data?.startDay ?? DEFAULT_START_DAY
  return { startDay, window: periodWindow(startDay, new Date()) }
}

export function usePeriodTxns(window: PeriodWindow) {
  return useTxnsInRange(window.startMs, window.endMs)
}

/**
 * Whether a JSON restore is allowed. Asks the restorer rather than deriving it
 * from `useTxnCount`, which excludes soft-deleted rows — those still block a
 * restore, and a mismatch would offer the picker only to fail on confirm.
 */
export function useCanRestore() {
  return useQuery({
    queryKey: [...TXN_QUERY_KEY, 'can-restore'],
    queryFn: () => canRestore(),
  })
}

export function useTxnCount() {
  const repo = useRepository()
  return useQuery({
    queryKey: [...TXN_QUERY_KEY, 'count'],
    queryFn: () => repo.countTxns(),
  })
}

/** Arbitrary window — used by the reports screen for multi-month history. */
export function useTxnsInRange(startMs: number, endMs: number) {
  const repo = useRepository()
  return useQuery({
    queryKey: [...TXN_QUERY_KEY, 'range', startMs, endMs],
    queryFn: () => repo.listTxnsInRange(startMs, endMs),
  })
}
