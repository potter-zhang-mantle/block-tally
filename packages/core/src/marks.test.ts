import { describe, expect, it } from 'vitest'
import { categoryMark } from './marks'

describe('categoryMark', () => {
  it('returns the first Han character for Chinese category names', () => {
    expect(categoryMark('餐饮')).toBe('餐')
    expect(categoryMark('交通')).toBe('交')
    expect(categoryMark('其他支出')).toBe('其')
  })

  it('returns two uppercase letters for Latin category names', () => {
    expect(categoryMark('Dining')).toBe('DI')
    expect(categoryMark('transport')).toBe('TR')
  })

  it('uses the initials when a Latin name has multiple words', () => {
    expect(categoryMark('Transfer in')).toBe('TI')
    expect(categoryMark('other income')).toBe('OI')
  })

  it('ignores surrounding whitespace', () => {
    expect(categoryMark('  购物  ')).toBe('购')
    expect(categoryMark('  Housing')).toBe('HO')
  })

  it('strips emoji prefixes left over from legacy seeds', () => {
    expect(categoryMark('🍜 餐饮')).toBe('餐')
    expect(categoryMark('🛍️ Shopping')).toBe('SH')
  })

  it('falls back to a neutral glyph for empty or symbol-only names', () => {
    expect(categoryMark('')).toBe('·')
    expect(categoryMark('   ')).toBe('·')
    expect(categoryMark('🍜')).toBe('·')
  })
})
