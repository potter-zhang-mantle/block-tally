import type { TxnKind } from './types'

/** The minimum a row needs to be grouped and netted. */
export interface DayGroupable {
  occurredAt: number
  kind: TxnKind
  baseAmountMinor: number
}

export interface DayGroup<T> {
  /** Local calendar day, `YYYY-MM-DD`. Stable key for lists. */
  dayKey: string
  /** Local midnight of that day, for locale-aware labelling by the caller. */
  startMs: number
  /** Income minus expense for the day. Transfers do not move net worth. */
  netMinor: number
  items: T[]
}

function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function signedMinor(item: DayGroupable): number {
  if (item.kind === 'income') return item.baseAmountMinor
  if (item.kind === 'expense') return -item.baseAmountMinor
  return 0
}

/**
 * Groups transactions into local calendar days, newest day first, preserving
 * the caller's ordering within each day (§06 screen 02 的日期分组).
 */
export function groupTxnsByDay<T extends DayGroupable>(items: readonly T[]): Array<DayGroup<T>> {
  const groups = new Map<string, DayGroup<T>>()

  for (const item of items) {
    const date = new Date(item.occurredAt)
    const dayKey = localDayKey(date)
    const existing = groups.get(dayKey)

    if (existing) {
      existing.items.push(item)
      existing.netMinor += signedMinor(item)
      continue
    }

    groups.set(dayKey, {
      dayKey,
      startMs: new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(),
      netMinor: signedMinor(item),
      items: [item],
    })
  }

  return [...groups.values()].sort((a, b) => b.startMs - a.startMs)
}
