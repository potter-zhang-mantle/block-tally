/**
 * Analytics primitives — pure, zero I/O, so the privacy rules stay testable.
 *
 * TRD-01 §1: events carry an event name, an anonymous device id and
 * coarse-grained parameters only. Raw amounts, merchants, notes and
 * user-defined category names must never reach this layer's output.
 */

const MS_PER_DAY = 86_400_000
const MS_PER_MINUTE = 60_000

/** Spending magnitude, in CNY: <10 / 10–50 / 50–200 / 200–1k / ≥1k. */
export type AmountBucket = 'lt10' | '10to50' | '50to200' | '200to1k' | 'gte1k'

const BUCKET_UPPER_BOUNDS_MINOR: ReadonlyArray<readonly [number, AmountBucket]> = [
  [1_000, 'lt10'],
  [5_000, '10to50'],
  [20_000, '50to200'],
  [100_000, '200to1k'],
]

/**
 * Maps an amount to a coarse bucket. The raw value never leaves the device,
 * so a leaked event stream cannot reconstruct what anyone spent.
 */
export function bucketAmount(amountMinor: number): AmountBucket {
  if (!Number.isInteger(amountMinor))
    throw new Error('amount must be an integer minor unit')

  const abs = Math.abs(amountMinor)
  for (const [upperBound, bucket] of BUCKET_UPPER_BOUNDS_MINOR)
    if (abs < upperBound) return bucket
  return 'gte1k'
}

export interface CategoryLabelInput {
  slug: string
  /** SQLite boolean: 1 for the shipped presets, 0 for anything the user made. */
  isSystem: number
}

/**
 * System preset slugs are a fixed, non-identifying vocabulary and can be
 * reported as-is. User-defined names are free text the user chose — they can
 * name a category after a person — so they collapse to `custom`.
 */
export function categoryLabel(input: CategoryLabelInput | null): string {
  if (!input) return 'none'
  return input.isSystem === 1 ? input.slug : 'custom'
}

/** Median of a sample, or null when empty. Does not mutate the input. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null

  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid] as number
  return ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2
}

/**
 * Local calendar day number since the epoch.
 *
 * `tzOffsetMinutes` is how far local time runs ahead of UTC (+480 for CN) —
 * the opposite sign of `Date.prototype.getTimezoneOffset`. Retention is a
 * calendar-day question, so a 23:30 and a 00:30 session must land on
 * different days even when they share a UTC date.
 */
export function dayIndex(ms: number, tzOffsetMinutes: number): number {
  return Math.floor((ms + tzOffsetMinutes * MS_PER_MINUTE) / MS_PER_DAY)
}

export interface RetentionInput {
  /** D0: the day of the user's first recorded activity. */
  firstActiveMs: number
  /** Every timestamp counting as activity (a save or a confirm, not an open). */
  activeMsList: readonly number[]
  offsetDays: number
  tzOffsetMinutes: number
}

/**
 * Whether the user was active on exactly D0 + `offsetDays`.
 *
 * TRD-01 §1 defines D30 retention as activity *on that day*, not "at any point
 * after" — a looser reading would inflate the number past the 15% gate.
 */
export function isRetainedAtOffset(input: RetentionInput): boolean {
  const { firstActiveMs, activeMsList, offsetDays, tzOffsetMinutes } = input
  if (activeMsList.length === 0) return false

  const targetDay = dayIndex(firstActiveMs, tzOffsetMinutes) + offsetDays
  return activeMsList.some((ms) => dayIndex(ms, tzOffsetMinutes) === targetDay)
}
