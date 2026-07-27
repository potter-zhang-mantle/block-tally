/**
 * Reducer behind the custom numeric keypad (§05 数字键盘).
 *
 * Kept as pure data so the 3-second entry path is testable without a renderer,
 * and so amounts never round-trip through floating point.
 */

const MAX_INTEGER_DIGITS = 9
const FRACTION_DIGITS = 2
const MINOR_PER_UNIT = 10 ** FRACTION_DIGITS

export interface AmountInputState {
  /** The digits currently being typed, e.g. `"23.5"`. Never empty. */
  readonly entry: string
  /** Sum committed with the `+` key, in minor units. `null` when unused. */
  readonly pendingMinor: number | null
}

export type AmountKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | '.'
  | 'backspace'
  | 'plus'

export const EMPTY_AMOUNT_INPUT: AmountInputState = { entry: '0', pendingMinor: null }

/** Minor units for a single entry buffer. Tolerates a trailing decimal point. */
function entryToMinor(entry: string): number {
  const normalized = entry.endsWith('.') ? entry.slice(0, -1) : entry
  if (normalized === '' || normalized === '0') return 0

  const [whole = '0', frac = ''] = normalized.split('.')
  return Number(whole) * MINOR_PER_UNIT + Number(frac.padEnd(FRACTION_DIGITS, '0') || '0')
}

function appendDigit(entry: string, digit: string): string {
  if (entry === '0') return digit

  const [whole = '', frac] = entry.split('.')
  if (frac === undefined) {
    if (whole.length >= MAX_INTEGER_DIGITS) return entry
    return `${entry}${digit}`
  }
  if (frac.length >= FRACTION_DIGITS) return entry
  return `${entry}${digit}`
}

function backspace(state: AmountInputState): AmountInputState {
  if (state.entry !== '0') {
    const next = state.entry.slice(0, -1)
    return { ...state, entry: next === '' ? '0' : next }
  }
  // Entry is already empty: the next deletion undoes the pending `+`.
  return EMPTY_AMOUNT_INPUT
}

function commitPlus(state: AmountInputState): AmountInputState {
  const entryMinor = entryToMinor(state.entry)
  if (entryMinor === 0) return state
  return { entry: '0', pendingMinor: (state.pendingMinor ?? 0) + entryMinor }
}

/** Applies one key press. Always returns a new state — never mutates. */
export function pressAmountKey(state: AmountInputState, key: AmountKey): AmountInputState {
  if (key === 'backspace') return backspace(state)
  if (key === 'plus') return commitPlus(state)
  if (key === '.')
    return state.entry.includes('.') ? state : { ...state, entry: `${state.entry}.` }
  return { ...state, entry: appendDigit(state.entry, key) }
}

/** What the big amount readout shows: the pending sum plus the live entry. */
export function amountInputTotalMinor(state: AmountInputState): number {
  return (state.pendingMinor ?? 0) + entryToMinor(state.entry)
}

/** The raw entry buffer, for rendering the caret line. */
export function amountInputDisplay(state: AmountInputState): string {
  return state.entry
}
