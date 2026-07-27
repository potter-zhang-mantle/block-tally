import { brand, darkNeutral, lightNeutral, semantic, WHITE } from './palette'

/**
 * Semantic colour roles. Light and dark share this exact shape so a screen
 * can be re-themed without touching layout (§07 双版本分叉点).
 */
export interface ThemeColors {
  canvas: string
  surface: string
  sunken: string
  /** One step deeper than `sunken`, for controls that sit on it. */
  sunkenStrong: string
  border: string
  faint: string

  ink: string
  inkSoft: string
  inkMuted: string

  /** Primary action background. */
  accent: string
  /** Ink that reads on top of `accent`. */
  onAccent: string
  /** Muted ink on top of `accent` — labels inside the balance card. */
  onAccentMuted: string
  /** Tinted fill for secondary buttons and category marks. */
  accentSoft: string
  /** Ink on top of `accentSoft`. */
  onAccentSoft: string
  /** Translucent tile fill layered on top of `accent`. */
  overlayOnAccent: string
  /** Translucent progress track layered on top of `accent`. */
  trackOnAccent: string
  /** High-contrast highlight on top of `accent`, e.g. the income figure. */
  highlightOnAccent: string

  income: string
  /** Expense has no colour of its own — see palette.semantic. */
  expense: string

  warn: string
  warnSurface: string
  warnBorder: string
  warnInk: string

  danger: string
  dangerSurface: string
  dangerBorder: string

  chain: string
  chainSurface: string
  chainInk: string

  /** Modal backdrop. */
  scrim: string
}

export const lightColors: ThemeColors = {
  canvas: lightNeutral.canvas,
  surface: lightNeutral.surface,
  sunken: lightNeutral.sunken,
  sunkenStrong: lightNeutral.sunkenStrong,
  border: lightNeutral.border,
  faint: lightNeutral.faint,

  ink: lightNeutral.ink,
  inkSoft: lightNeutral.inkSoft,
  inkMuted: lightNeutral.inkMuted,

  accent: brand[700],
  onAccent: WHITE,
  onAccentMuted: brand[300],
  accentSoft: brand[100],
  onAccentSoft: brand[600],
  overlayOnAccent: 'rgba(255, 255, 255, 0.09)',
  trackOnAccent: 'rgba(255, 255, 255, 0.16)',
  highlightOnAccent: brand.onDark,

  income: semantic.income,
  expense: lightNeutral.ink,

  warn: semantic.warn,
  warnSurface: semantic.warnSurface,
  warnBorder: semantic.warnBorder,
  warnInk: semantic.warnInk,

  danger: semantic.danger,
  dangerSurface: semantic.dangerSurface,
  dangerBorder: semantic.dangerBorder,

  chain: semantic.chain,
  chainSurface: semantic.chainSurface,
  chainInk: semantic.chain,

  scrim: 'rgba(16, 28, 23, 0.32)',
}

/**
 * Dark mapping. The primary inverts to `brand.onDark` and the deep green
 * retreats to being a background, which is what keeps button contrast ≥ 7:1
 * (§07 screen 16).
 */
export const darkColors: ThemeColors = {
  canvas: darkNeutral.canvas,
  surface: darkNeutral.surface,
  sunken: darkNeutral.elevated,
  sunkenStrong: darkNeutral.elevatedStrong,
  border: darkNeutral.border,
  faint: darkNeutral.faint,

  ink: darkNeutral.ink,
  inkSoft: darkNeutral.inkSoft,
  inkMuted: darkNeutral.inkMuted,

  accent: brand.onDark,
  onAccent: brand.onDarkInk,
  onAccentMuted: darkNeutral.inkSoft,
  accentSoft: darkNeutral.elevated,
  onAccentSoft: brand.onDark,
  overlayOnAccent: 'rgba(11, 45, 33, 0.12)',
  trackOnAccent: 'rgba(11, 45, 33, 0.20)',
  highlightOnAccent: brand.onDarkInk,

  income: semantic.incomeOnDark,
  expense: darkNeutral.ink,

  warn: semantic.warnOnDark,
  warnSurface: semantic.warnSurfaceOnDark,
  warnBorder: semantic.warnBorderOnDark,
  warnInk: semantic.warnOnDark,

  danger: semantic.danger,
  dangerSurface: semantic.warnSurfaceOnDark,
  dangerBorder: semantic.dangerBorder,

  chain: semantic.chainOnDark,
  chainSurface: semantic.chainSurfaceOnDark,
  chainInk: semantic.chainOnDark,

  scrim: 'rgba(0, 0, 0, 0.5)',
}

/**
 * Active palette. Phase 0 ships the CN light edition only; `darkColors` is
 * defined now so the Global build has nothing left to invent.
 */
export const colors = lightColors
