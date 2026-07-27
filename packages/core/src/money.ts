/** Minor-unit money helpers. Never use floating point for money math. */

export function assertPositiveMinor(amountMinor: number): void {
  if (!Number.isInteger(amountMinor))
    throw new Error('amount must be an integer minor unit')
  if (amountMinor <= 0) throw new Error('amount must be positive')
}

export function parseDecimalToMinor(input: string, fractionDigits = 2): number {
  const trimmed = input.trim().replace(/,/g, '')
  if (!/^\d+(\.\d+)?$/.test(trimmed)) throw new Error(`invalid amount: ${input}`)

  const [wholePart = '0', fracPart = ''] = trimmed.split('.')
  if (fracPart.length > fractionDigits)
    throw new Error(`too many decimal places: ${input}`)

  const paddedFrac = fracPart.padEnd(fractionDigits, '0')
  const minor = Number(wholePart) * 10 ** fractionDigits + Number(paddedFrac || '0')
  assertPositiveMinor(minor)
  return minor
}

export function formatMinor(amountMinor: number, fractionDigits = 2): string {
  if (!Number.isInteger(amountMinor))
    throw new Error('amount must be an integer minor unit')
  const sign = amountMinor < 0 ? '-' : ''
  const abs = Math.abs(amountMinor)
  const whole = Math.floor(abs / 10 ** fractionDigits)
  const frac = String(abs % 10 ** fractionDigits).padStart(fractionDigits, '0')
  return `${sign}${whole}.${frac}`
}

/**
 * Display formatting for the UI: same value as `formatMinor`, with thousands
 * separators. Kept separate so persisted/exported values never pick up commas.
 */
export function formatMinorGrouped(amountMinor: number, fractionDigits = 2): string {
  const plain = formatMinor(amountMinor, fractionDigits)
  const negative = plain.startsWith('-')
  const unsigned = negative ? plain.slice(1) : plain
  const [whole = '0', frac = ''] = unsigned.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}${frac ? `.${frac}` : ''}`
}

export function addMinor(a: number, b: number): number {
  return a + b
}
