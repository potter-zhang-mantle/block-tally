import { colors, typography } from '@/lib/theme'
import { formatMinorGrouped } from '@blocktally/core'
import { Text, type StyleProp, type TextStyle } from 'react-native'

export type AmountTone = 'expense' | 'income' | 'neutral' | 'inverse' | 'muted'

const TONE_COLOR: Record<AmountTone, string> = {
  expense: colors.expense,
  income: colors.income,
  neutral: colors.ink,
  inverse: colors.onAccent,
  muted: colors.inkMuted,
}

export type AmountSize = 'display' | 'lg' | 'md' | 'sm'

const SIZE_STYLE: Record<AmountSize, TextStyle> = {
  display: typography.displayAmount,
  lg: { ...typography.displayAmount, fontSize: 32, letterSpacing: -0.6 },
  md: typography.amount,
  sm: typography.amountSm,
}

export interface AmountProps {
  /**
   * Value in minor units (fen). Transaction amounts are non-negative and get
   * their sign from `signed`; balances may be negative and sign themselves.
   */
  minor: number
  tone?: AmountTone
  size?: AmountSize
  /** Prefix `+` / `-` derived from the tone. Off for balances and totals. */
  signed?: boolean
  /** Currency symbol prefix, e.g. `¥`. */
  symbol?: string
  style?: StyleProp<TextStyle>
}

/**
 * The single way money is rendered. Mono + tabular figures so decimal points
 * line up down a list (§03 规则) — this is the ledger's credibility cue.
 */
export function Amount({
  minor,
  tone = 'neutral',
  size = 'md',
  signed = false,
  symbol,
  style,
}: AmountProps) {
  const sign = signed ? (tone === 'income' ? '+' : '-') : minor < 0 ? '-' : ''
  const text = `${sign}${symbol ?? ''}${formatMinorGrouped(Math.abs(minor))}`

  return (
    <Text
      style={[SIZE_STYLE[size], { color: TONE_COLOR[tone] }, style]}
      numberOfLines={1}
      allowFontScaling={false}
    >
      {text}
    </Text>
  )
}
