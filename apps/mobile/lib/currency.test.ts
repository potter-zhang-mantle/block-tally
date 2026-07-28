import { describe, expect, it } from 'vitest'
import { currencySymbol } from './currency'

describe('currencySymbol', () => {
  it('maps the supported currencies', () => {
    expect(currencySymbol('CNY')).toBe('¥')
    expect(currencySymbol('USD')).toBe('$')
    expect(currencySymbol('HKD')).toBe('HK$')
  })

  it('defaults to CNY when settings have not loaded yet', () => {
    expect(currencySymbol(undefined)).toBe('¥')
  })

  it('falls back to the ISO code so an unmapped currency is never blank', () => {
    // A blank prefix would render 「 1,200」 with no hint of the currency.
    expect(currencySymbol('SGD')).toBe('SGD ')
  })
})
