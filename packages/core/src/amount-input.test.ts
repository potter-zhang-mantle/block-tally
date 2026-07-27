import { describe, expect, it } from 'vitest'
import {
  amountInputDisplay,
  amountInputTotalMinor,
  EMPTY_AMOUNT_INPUT,
  pressAmountKey,
  type AmountInputState,
} from './amount-input'

function press(keys: string[]): AmountInputState {
  return keys.reduce(
    (state, key) => pressAmountKey(state, key as Parameters<typeof pressAmountKey>[1]),
    EMPTY_AMOUNT_INPUT,
  )
}

describe('pressAmountKey', () => {
  it('starts empty at zero', () => {
    expect(amountInputDisplay(EMPTY_AMOUNT_INPUT)).toBe('0')
    expect(amountInputTotalMinor(EMPTY_AMOUNT_INPUT)).toBe(0)
  })

  it('appends digits and replaces the leading zero', () => {
    expect(amountInputDisplay(press(['2', '3']))).toBe('23')
    expect(amountInputTotalMinor(press(['2', '3']))).toBe(2300)
  })

  it('accepts at most two decimal places', () => {
    expect(amountInputDisplay(press(['2', '.', '5', '6', '7']))).toBe('2.56')
    expect(amountInputTotalMinor(press(['2', '.', '5', '6', '7']))).toBe(256)
  })

  it('ignores a second decimal point', () => {
    expect(amountInputDisplay(press(['1', '.', '2', '.', '3']))).toBe('1.23')
  })

  it('caps the integer part at nine digits', () => {
    const state = press(['1', '2', '3', '4', '5', '6', '7', '8', '9', '9'])
    expect(amountInputDisplay(state)).toBe('123456789')
  })

  it('backspaces one character at a time and floors at zero', () => {
    expect(amountInputDisplay(press(['2', '3', 'backspace']))).toBe('2')
    expect(amountInputDisplay(press(['2', 'backspace', 'backspace']))).toBe('0')
  })

  describe('plus', () => {
    it('accumulates the entry and resets the buffer', () => {
      const state = press(['2', '3', 'plus'])
      expect(state.pendingMinor).toBe(2300)
      expect(amountInputDisplay(state)).toBe('0')
      expect(amountInputTotalMinor(state)).toBe(2300)
    })

    it('totals the pending sum with the current entry', () => {
      const state = press(['2', '3', 'plus', '3', '5'])
      expect(amountInputTotalMinor(state)).toBe(5800)
    })

    it('chains across several additions', () => {
      const state = press(['1', '0', 'plus', '2', '0', 'plus', '5'])
      expect(amountInputTotalMinor(state)).toBe(3500)
    })

    it('is a no-op on an empty entry so the total never double-counts', () => {
      const state = press(['2', '3', 'plus', 'plus'])
      expect(state.pendingMinor).toBe(2300)
      expect(amountInputTotalMinor(state)).toBe(2300)
    })

    it('backspace clears the pending sum once the entry is empty', () => {
      const state = press(['2', '3', 'plus', '5', 'backspace', 'backspace'])
      expect(state.pendingMinor).toBeNull()
      expect(amountInputTotalMinor(state)).toBe(0)
    })
  })

  it('drops a trailing decimal point when totalling', () => {
    expect(amountInputTotalMinor(press(['7', '.']))).toBe(700)
  })
})
