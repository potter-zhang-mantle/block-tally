import { describe, expect, it } from 'vitest'
import { formatMinor, parseDecimalToMinor } from './money'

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
