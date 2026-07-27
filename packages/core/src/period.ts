export interface PeriodWindow {
  startMs: number
  endMs: number
  label: string
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

function clampDay(year: number, monthIndex: number, day: number): number {
  return Math.min(day, daysInMonth(year, monthIndex))
}

function atLocalMidnight(year: number, monthIndex: number, day: number): number {
  return new Date(year, monthIndex, day, 0, 0, 0, 0).getTime()
}

/**
 * Accounting month driven by payday `startDay` (1–28).
 * Example: startDay=25, date=2026-07-10 → window [2026-06-25, 2026-07-25).
 */
export function periodWindow(startDay: number, date: Date): PeriodWindow {
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 28)
    throw new Error('startDay must be an integer between 1 and 28')

  const year = date.getFullYear()
  const month = date.getMonth()
  const day = date.getDate()

  let startYear = year
  let startMonth = month
  if (day < startDay) {
    startMonth -= 1
    if (startMonth < 0) {
      startMonth = 11
      startYear -= 1
    }
  }

  const endMonth = startMonth + 1
  const endYear = startMonth === 11 ? startYear + 1 : startYear
  const endMonthIndex = startMonth === 11 ? 0 : endMonth

  const startMs = atLocalMidnight(
    startYear,
    startMonth,
    clampDay(startYear, startMonth, startDay),
  )
  const endMs = atLocalMidnight(
    endYear,
    endMonthIndex,
    clampDay(endYear, endMonthIndex, startDay),
  )

  const label = `${startYear}-${String(startMonth + 1).padStart(2, '0')}`
  return { startMs, endMs, label }
}

export function isInWindow(
  occurredAt: number,
  window: PeriodWindow,
): boolean {
  return occurredAt >= window.startMs && occurredAt < window.endMs
}
