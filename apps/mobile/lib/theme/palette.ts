/**
 * Raw colour ramps — BlockTally Design System v1.0 §02.
 *
 * These are the only literal hex values in the app. Everything else consumes
 * the semantic roles in `./colors`. The brand ramp is an expansion of the
 * pre-existing product green `#0F3D2E`, which stays the primary.
 */

export const brand = {
  50: '#F0F6F2',
  100: '#DDEAE3',
  300: '#A9CDBB',
  500: '#4E8E72',
  600: '#16624A',
  /** Primary. */
  700: '#0F3D2E',
  /** Primary inverted for dark surfaces — keeps contrast ≥ 7:1. */
  onDark: '#8BE0B4',
  /** Ink that reads on top of `onDark`. */
  onDarkInk: '#0B2D21',
} as const

/** Pure white — the ink that reads on the brand green. */
export const WHITE = '#FFFFFF'

export const lightNeutral = {
  canvas: '#F2F5F2',
  surface: WHITE,
  sunken: '#E8EEEA',
  /** One step deeper than `sunken` — keypad utility keys. */
  sunkenStrong: '#D7E0DA',
  border: '#DCE4DE',
  /** Disabled controls and inactive tab glyphs. */
  faint: '#C7D3CB',
  /** Secondary body copy. */
  inkSoft: '#4B5C53',
  /** Captions and metadata. */
  inkMuted: '#7C8C83',
  ink: '#101C17',
} as const

export const darkNeutral = {
  canvas: '#0B100D',
  surface: '#141B17',
  elevated: '#1D2721',
  /** One step deeper than `elevated` — keypad utility keys. */
  elevatedStrong: '#232E27',
  border: '#2A352E',
  faint: '#3A463F',
  inkSoft: '#8C9E94',
  inkMuted: '#8C9E94',
  ink: '#E9F0EB',
} as const

/**
 * Semantic accents. Used sparingly — at most two per screen (§02).
 * Expense deliberately has no colour of its own: it renders as plain ink,
 * because a ledger that paints every purchase red reads as an alarm.
 */
export const semantic = {
  income: '#0B6E4F',
  incomeOnDark: brand.onDark,

  warn: '#B4690E',
  warnSurface: '#FDF2E2',
  warnBorder: '#F0DDBE',
  warnInk: '#7A4708',
  warnOnDark: '#E0B063',
  warnSurfaceOnDark: '#2E2617',
  warnBorderOnDark: '#4A3B1E',

  danger: '#B42318',
  dangerSurface: '#F7E6E4',
  dangerBorder: '#F0C9C5',

  /** On-chain provenance — Global edition only, never used in the CN build. */
  chain: '#3B5BD9',
  chainSurface: '#EEF1FD',
  chainOnDark: '#9FB4F5',
  chainSurfaceOnDark: '#1B2440',
  chainBorderOnDark: '#2B3A5E',
} as const

/** Ordered ramp for donut slices and stacked series (§05 图表元件). */
export const chartRamp = [
  brand[700],
  brand[600],
  brand[500],
  brand[300],
  brand[100],
] as const
