/** Display symbols for the currencies the CN and Global editions can select. */
const SYMBOLS: Record<string, string> = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  HKD: 'HK$',
}

/** Falls back to the ISO code so an unmapped currency is never silently blank. */
export function currencySymbol(code: string | undefined): string {
  if (!code) return SYMBOLS.CNY!
  return SYMBOLS[code] ?? `${code} `
}
