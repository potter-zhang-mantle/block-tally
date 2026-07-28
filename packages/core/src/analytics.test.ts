import { describe, expect, test } from 'vitest'
import {
  bucketAmount,
  categoryLabel,
  dayIndex,
  isRetainedAtOffset,
  median,
} from './analytics'

/** Shanghai. Positive minutes = ahead of UTC. */
const TZ_CN = 480

describe('bucketAmount', () => {
  test('buckets amounts by spending magnitude, never the raw value', () => {
    // Arrange / Act / Assert — boundaries are half-open [lower, upper)
    expect(bucketAmount(1)).toBe('lt10')
    expect(bucketAmount(999)).toBe('lt10')
    expect(bucketAmount(1000)).toBe('10to50')
    expect(bucketAmount(4999)).toBe('10to50')
    expect(bucketAmount(5000)).toBe('50to200')
    expect(bucketAmount(19_999)).toBe('50to200')
    expect(bucketAmount(20_000)).toBe('200to1k')
    expect(bucketAmount(99_999)).toBe('200to1k')
    expect(bucketAmount(100_000)).toBe('gte1k')
    expect(bucketAmount(9_999_900)).toBe('gte1k')
  })

  test('throws on non-integer minor units', () => {
    expect(() => bucketAmount(10.5)).toThrow(/integer/)
  })
})

describe('categoryLabel', () => {
  test('reports the slug for system presets', () => {
    expect(categoryLabel({ slug: 'food', isSystem: 1 })).toBe('food')
  })

  test('masks user-defined category names, which are themselves private', () => {
    // A user category named 给某某的钱 must never reach the event stream.
    expect(categoryLabel({ slug: '给某某的钱', isSystem: 0 })).toBe('custom')
  })

  test('masks a missing category', () => {
    expect(categoryLabel(null)).toBe('none')
  })
})

describe('median', () => {
  test('returns null for an empty sample', () => {
    expect(median([])).toBeNull()
  })

  test('returns the middle value for an odd sample', () => {
    expect(median([5000, 1000, 3000])).toBe(3000)
  })

  test('averages the two middle values for an even sample', () => {
    expect(median([1000, 2000, 3000, 5000])).toBe(2500)
  })

  test('does not mutate the caller array', () => {
    const input = [3000, 1000, 2000]
    median(input)
    expect(input).toEqual([3000, 1000, 2000])
  })
})

describe('dayIndex', () => {
  test('groups timestamps by local calendar day, not UTC day', () => {
    // 2026-07-27T23:30+08:00 and 2026-07-28T00:30+08:00 are different local
    // days but the same UTC day — the retention window must follow local time.
    const lateNight = Date.parse('2026-07-27T15:30:00Z') // 23:30 CN
    const afterMidnight = Date.parse('2026-07-27T16:30:00Z') // 00:30 CN next day
    expect(dayIndex(afterMidnight, TZ_CN) - dayIndex(lateNight, TZ_CN)).toBe(1)
  })

  test('treats the same local day as one index', () => {
    const morning = Date.parse('2026-07-27T01:00:00Z') // 09:00 CN
    const evening = Date.parse('2026-07-27T13:00:00Z') // 21:00 CN
    expect(dayIndex(morning, TZ_CN)).toBe(dayIndex(evening, TZ_CN))
  })
})

describe('isRetainedAtOffset', () => {
  const firstActiveMs = Date.parse('2026-06-01T02:00:00Z') // D0, 10:00 CN

  test('counts a user active exactly on D30 as retained', () => {
    const d30 = Date.parse('2026-07-01T05:00:00Z') // D0 + 30 days
    expect(
      isRetainedAtOffset({
        firstActiveMs,
        activeMsList: [firstActiveMs, d30],
        offsetDays: 30,
        tzOffsetMinutes: TZ_CN,
      }),
    ).toBe(true)
  })

  test('does not count activity on D29 or D31 as D30 retention', () => {
    const d29 = Date.parse('2026-06-30T05:00:00Z')
    const d31 = Date.parse('2026-07-02T05:00:00Z')
    expect(
      isRetainedAtOffset({
        firstActiveMs,
        activeMsList: [firstActiveMs, d29, d31],
        offsetDays: 30,
        tzOffsetMinutes: TZ_CN,
      }),
    ).toBe(false)
  })

  test('is false when the user never came back', () => {
    expect(
      isRetainedAtOffset({
        firstActiveMs,
        activeMsList: [firstActiveMs],
        offsetDays: 30,
        tzOffsetMinutes: TZ_CN,
      }),
    ).toBe(false)
  })

  test('is false for an empty activity list', () => {
    expect(
      isRetainedAtOffset({
        firstActiveMs,
        activeMsList: [],
        offsetDays: 30,
        tzOffsetMinutes: TZ_CN,
      }),
    ).toBe(false)
  })
})
