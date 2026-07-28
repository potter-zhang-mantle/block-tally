import { describe, expect, it } from 'vitest'
import {
  dayLabel,
  daysFromToday,
  daysRemaining,
  monthLabel,
  monthNumberLabel,
  shortMonthLabel,
  timeLabel,
} from './format'

/** Fixed "now" so the relative labels are deterministic. */
const NOW = new Date(2026, 6, 27, 14, 30)

describe('daysFromToday', () => {
  it('counts whole calendar days, not 24-hour spans', () => {
    // 23:59 yesterday to 00:01 today is two minutes but one calendar day.
    const lateYesterday = new Date(2026, 6, 26, 23, 59).getTime()
    const earlyToday = new Date(2026, 6, 27, 0, 1)

    expect(daysFromToday(lateYesterday, earlyToday)).toBe(-1)
  })

  it('is zero anywhere within today', () => {
    expect(daysFromToday(new Date(2026, 6, 27, 0, 0).getTime(), NOW)).toBe(0)
    expect(daysFromToday(new Date(2026, 6, 27, 23, 59).getTime(), NOW)).toBe(0)
  })

  it('is positive for future days', () => {
    expect(daysFromToday(new Date(2026, 6, 29, 9, 0).getTime(), NOW)).toBe(2)
  })
})

describe('dayLabel', () => {
  it('uses relative wording for the three most back-dated days', () => {
    expect(dayLabel(new Date(2026, 6, 27, 9, 0).getTime(), NOW)).toBe('今天')
    expect(dayLabel(new Date(2026, 6, 26, 9, 0).getTime(), NOW)).toBe('昨天')
    expect(dayLabel(new Date(2026, 6, 25, 9, 0).getTime(), NOW)).toBe('前天')
  })

  it('falls back to a date once past 前天', () => {
    expect(dayLabel(new Date(2026, 6, 24, 9, 0).getTime(), NOW)).toBe('7月24日')
  })

  it('includes the year only for other years', () => {
    expect(dayLabel(new Date(2026, 0, 3).getTime(), NOW)).toBe('1月3日')
    expect(dayLabel(new Date(2025, 11, 31).getTime(), NOW)).toBe('2025年12月31日')
  })
})

describe('timeLabel', () => {
  it('zero-pads both fields so the column stays aligned', () => {
    expect(timeLabel(new Date(2026, 6, 27, 9, 5).getTime())).toBe('09:05')
    expect(timeLabel(new Date(2026, 6, 27, 0, 0).getTime())).toBe('00:00')
    expect(timeLabel(new Date(2026, 6, 27, 23, 59).getTime())).toBe('23:59')
  })
})

describe('monthLabel', () => {
  it('renders a one-indexed month', () => {
    expect(monthLabel(new Date(2026, 0, 15).getTime())).toBe('2026 年 1 月')
    expect(monthLabel(new Date(2026, 11, 15).getTime())).toBe('2026 年 12 月')
  })
})

describe('shortMonthLabel / monthNumberLabel', () => {
  it('strips the leading zero from an ISO month', () => {
    expect(shortMonthLabel('2026-07')).toBe('7月')
    expect(monthNumberLabel('2026-07')).toBe('7')
  })

  it('handles December without padding artefacts', () => {
    expect(shortMonthLabel('2026-12')).toBe('12月')
    expect(monthNumberLabel('2026-12')).toBe('12')
  })

  it('degrades to 0 on a malformed month rather than NaN', () => {
    expect(monthNumberLabel('nonsense')).toBe('0')
  })
})

describe('daysRemaining', () => {
  it('rounds a partial day up — a window closing tonight still has a day left', () => {
    const endMs = new Date(2026, 6, 28, 0, 0).getTime()

    expect(daysRemaining(endMs, NOW)).toBe(1)
  })

  it('floors at zero for a window that already closed', () => {
    const endMs = new Date(2026, 6, 20).getTime()

    expect(daysRemaining(endMs, NOW)).toBe(0)
  })
})
