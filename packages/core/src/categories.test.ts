import { describe, expect, it } from 'vitest'
import { SYSTEM_CATEGORIES } from './categories'

describe('SYSTEM_CATEGORIES', () => {
  it('has unique slugs', () => {
    // `category.slug` is UNIQUE in SQLite: a duplicate here makes seeding a
    // fresh install throw, which bricks first launch rather than degrading.
    const slugs = SYSTEM_CATEGORIES.map((row) => row.slug)

    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('ships both expense and income presets', () => {
    const kinds = new Set(SYSTEM_CATEGORIES.map((row) => row.kind))

    expect(kinds).toEqual(new Set(['expense', 'income']))
  })

  it('gives every preset a name, an icon and a positive sort order', () => {
    for (const row of SYSTEM_CATEGORIES) {
      expect(row.nameZh.length, row.slug).toBeGreaterThan(0)
      expect(row.nameEn.length, row.slug).toBeGreaterThan(0)
      expect(row.icon.length, row.slug).toBeGreaterThan(0)
      expect(row.sortOrder, row.slug).toBeGreaterThan(0)
    }
  })

  it('keeps sort order unique within each kind so the 宫格 order is stable', () => {
    for (const kind of ['expense', 'income'] as const) {
      const orders = SYSTEM_CATEGORIES.filter((row) => row.kind === kind).map(
        (row) => row.sortOrder,
      )
      expect(new Set(orders).size, kind).toBe(orders.length)
    }
  })
})
