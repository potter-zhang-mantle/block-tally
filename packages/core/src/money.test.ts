import { describe, expect, it } from 'vitest'
import { formatMinor, formatMinorGrouped, parseDecimalToMinor } from './money'

describe('parseDecimalToMinor', () => {
  it('parses yuan decimals to fen', () => {
    expect(parseDecimalToMinor('23.5')).toBe(2350)
    expect(parseDecimalToMinor('23.50')).toBe(2350)
    expect(parseDecimalToMinor('0.01')).toBe(1)
  })

  it('throws on non-positive or invalid input', () => {
    expect(() => parseDecimalToMinor('0')).toThrow()
    expect(() => parseDecimalToMinor('-1')).toThrow()
    expect(() => parseDecimalToMinor('abc')).toThrow()
    expect(() => parseDecimalToMinor('1.234')).toThrow()
  })
})

describe('formatMinor', () => {
  it('formats fen back to decimal string', () => {
    expect(formatMinor(2350)).toBe('23.50')
    expect(formatMinor(1)).toBe('0.01')
  })
})

describe('formatMinorGrouped', () => {
  it('groups thousands with commas', () => {
    expect(formatMinorGrouped(1800000)).toBe('18,000.00')
    expect(formatMinorGrouped(123456789)).toBe('1,234,567.89')
  })

  it('leaves amounts below one thousand untouched', () => {
    expect(formatMinorGrouped(2350)).toBe('23.50')
    expect(formatMinorGrouped(0)).toBe('0.00')
  })

  it('keeps the minus sign outside the grouping', () => {
    expect(formatMinorGrouped(-1800000)).toBe('-18,000.00')
  })

  it('honours a custom fraction digit count', () => {
    expect(formatMinorGrouped(1234567, 3)).toBe('1,234.567')
  })
})
