import { colors, radius } from '@/lib/theme'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'

export type ProgressTone = 'accent' | 'warn' | 'onAccent'

const TRACK_HEIGHT = 8

export interface ProgressBarProps {
  /** 0–1. Values above 1 are clamped; use `tone="warn"` to signal the overrun. */
  ratio: number
  tone?: ProgressTone
  height?: number
  /** Darker track, for bars sitting on the deep-green hero card. */
  onDark?: boolean
  style?: StyleProp<ViewStyle>
}

/** §05 图表元件 — the budget/category progress bar. */
export function ProgressBar({
  ratio,
  tone = 'accent',
  height = TRACK_HEIGHT,
  onDark = false,
  style,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0))
  const radiusValue = height / 2

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[
        styles.track,
        { height, borderRadius: radiusValue },
        onDark ? styles.trackOnDark : styles.trackDefault,
        style,
      ]}
    >
      <View
        style={[
          { width: `${clamped * 100}%`, height, borderRadius: radiusValue },
          fillStyles[tone],
        ]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', borderRadius: radius.input },
  trackDefault: { backgroundColor: colors.sunken },
  trackOnDark: { backgroundColor: colors.trackOnAccent },
})

const fillStyles = StyleSheet.create({
  accent: { backgroundColor: colors.accent },
  warn: { backgroundColor: colors.warn },
  onAccent: { backgroundColor: colors.onAccentMuted },
})
