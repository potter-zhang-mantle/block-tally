/** Locale copy for the CN edition. Kept out of `@blocktally/core` so the
 *  Global build can swap wording without touching domain logic. */

const MS_PER_DAY = 86_400_000

function localMidnight(ms: number): number {
  const date = new Date(ms)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Whole local days between two instants — negative when `ms` is in the past. */
export function daysFromToday(ms: number, now: Date = new Date()): number {
  return Math.round((localMidnight(ms) - localMidnight(now.getTime())) / MS_PER_DAY)
}

/** `今天` / `昨天` / `7月25日` — the day separator in the ledger list. */
export function dayLabel(ms: number, now: Date = new Date()): string {
  const delta = daysFromToday(ms, now)
  if (delta === 0) return '今天'
  if (delta === -1) return '昨天'
  if (delta === -2) return '前天'

  const date = new Date(ms)
  const day = `${date.getMonth() + 1}月${date.getDate()}日`
  return date.getFullYear() === now.getFullYear() ? day : `${date.getFullYear()}年${day}`
}

/** `12:41`, zero-padded so the metadata column stays aligned. */
export function timeLabel(ms: number): string {
  const date = new Date(ms)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** `2026 年 7 月` — the ledger header. */
export function monthLabel(ms: number): string {
  const date = new Date(ms)
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`
}

function monthNumber(isoMonth: string): number {
  return Number(isoMonth.split('-')[1] ?? '0')
}

/** `7月` — bar chart axis labels when the columns are wide enough. */
export function shortMonthLabel(isoMonth: string): string {
  return `${monthNumber(isoMonth)}月`
}

/** `7` — axis labels for a 12-column chart, where `7月` would wrap. */
export function monthNumberLabel(isoMonth: string): string {
  return String(monthNumber(isoMonth))
}

/** Days left in the current accounting window, floored at zero. */
export function daysRemaining(endMs: number, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((endMs - now.getTime()) / MS_PER_DAY))
}
