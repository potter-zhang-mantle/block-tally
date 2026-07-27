import { Platform, type TextStyle } from 'react-native'
import { brand, lightNeutral } from './palette'

/** 4pt base scale (§04). `screen` is the left/right safe margin. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  screen: 16,
  card: 20,
} as const

/** Corner radii by role (§04). */
export const radius = {
  input: 8,
  row: 12,
  card: 16,
  sheet: 22,
  pill: 999,
} as const

/** Minimum hit target — 44×44, enforced on every interactive component. */
export const HIT_SLOP_MIN = 44

/**
 * Amounts are always mono with tabular figures: aligned decimal points are the
 * first thing that makes a ledger look trustworthy (§03 规则).
 * Body copy uses the platform face, which is PingFang SC on iOS and
 * Noto Sans CJK on Android — the same fallback the design doc assumes.
 */
export const fontFamily = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
} as const

const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] }

/** Type scale: 12 · 13 · 15 · 17 · 20 · 28 · 44 (§03). */
export const typography = {
  displayAmount: {
    fontFamily: fontFamily.mono,
    fontSize: 44,
    fontWeight: '600',
    letterSpacing: -0.9,
    ...TABULAR,
  },
  titleLg: { fontSize: 28, fontWeight: '700', letterSpacing: -0.3 },
  titleMd: { fontSize: 20, fontWeight: '700' },
  titleSm: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 22 },
  bodyStrong: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '400' },
  amount: { fontFamily: fontFamily.mono, fontSize: 16, fontWeight: '600', ...TABULAR },
  amountSm: { fontFamily: fontFamily.mono, fontSize: 13, fontWeight: '500', ...TABULAR },
  mono: { fontFamily: fontFamily.mono, fontSize: 12, ...TABULAR },
} as const satisfies Record<string, TextStyle>

/** flat · raised · overlay (§04 层级与动效). */
export const elevation = {
  flat: {},
  raised: {
    shadowColor: lightNeutral.ink,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  overlay: {
    shadowColor: lightNeutral.ink,
    shadowOpacity: 0.14,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  fab: {
    shadowColor: brand[700],
    shadowOpacity: 0.34,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
} as const

/** Transitions are short enough to feel like direct manipulation (§04). */
export const motion = {
  durationFast: 120,
  durationNormal: 160,
  /** Press feedback scale for the save key — no full-screen overlay, ever. */
  pressScale: 0.97,
} as const
