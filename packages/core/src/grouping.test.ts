import { describe, expect, it } from 'vitest'
import { groupTxnsByDay } from './grouping'

function at(year: number, month: number, day: number, hour = 12): number {
  return new Date(year, month - 1, day, hour).getTime()
}

const base = { baseAmountMinor: 0, kind: 'expense' as const }

describe('groupTxnsByDay', () => {
  it('returns no groups for an empty list', () => {
    expect(groupTxnsByDay([])).toEqual([])
  })

  it('buckets transactions that share a local calendar day', () => {
    const groups = groupTxnsByDay([
      { ...base, id: 'a', occurredAt: at(2026, 7, 27, 9), baseAmountMinor: 2300 },
      { ...base, id: 'b', occurredAt: at(2026, 7, 27, 20), baseAmountMinor: 3500 },
      { ...base, id: 'c', occurredAt: at(2026, 7, 26, 8), baseAmountMinor: 1000 },
    ])

    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([['a', 'b'], ['c']])
  })

  it('orders groups newest first and keeps input order inside a day', () => {
    const groups = groupTxnsByDay([
      { ...base, id: 'old', occurredAt: at(2026, 7, 1) },
      { ...base, id: 'new', occurredAt: at(2026, 7, 27) },
    ])

    expect(groups.map((g) => g.items[0]!.id)).toEqual(['new', 'old'])
  })

  it('nets income against expense for the day total', () => {
    const groups = groupTxnsByDay([
      { id: 'a', kind: 'expense', occurredAt: at(2026, 7, 27), baseAmountMinor: 2300 },
      { id: 'b', kind: 'income', occurredAt: at(2026, 7, 27), baseAmountMinor: 10000 },
    ])

    expect(groups[0]!.netMinor).toBe(7700)
  })

  it('ignores transfers in the day total', () => {
    const groups = groupTxnsByDay([
      { id: 'a', kind: 'expense', occurredAt: at(2026, 7, 27), baseAmountMinor: 2300 },
      { id: 'b', kind: 'transfer', occurredAt: at(2026, 7, 27), baseAmountMinor: 90000 },
    ])

    expect(groups[0]!.netMinor).toBe(-2300)
  })

  it('exposes the day start so callers can label it', () => {
    const groups = groupTxnsByDay([
      { ...base, id: 'a', occurredAt: at(2026, 7, 27, 23) },
    ])

    expect(new Date(groups[0]!.startMs).getHours()).toBe(0)
    expect(groups[0]!.dayKey).toBe('2026-07-27')
  })
})
