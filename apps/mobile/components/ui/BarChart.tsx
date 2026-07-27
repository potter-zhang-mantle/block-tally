import { brand, colors, space, typography } from '@/lib/theme'
import { StyleSheet, Text, View } from 'react-native'

export interface Bar {
  key: string
  label: string
  value: number
  /** The current period — rendered in the primary colour. */
  highlighted?: boolean
}

export interface BarChartProps {
  bars: ReadonlyArray<Bar>
  height?: number
}

const DEFAULT_HEIGHT = 96
/** Zero-value months still get a visible stub so the axis reads as continuous. */
const MIN_BAR_RATIO = 0.04

/** §05 图表元件 / §06 screen 08 — 近 6 个月支出. */
export function BarChart({ bars, height = DEFAULT_HEIGHT }: BarChartProps) {
  const max = Math.max(...bars.map((bar) => bar.value), 0)

  return (
    <View style={[styles.chart, { height }]}>
      {bars.map((bar) => {
        const ratio = max === 0 ? MIN_BAR_RATIO : Math.max(bar.value / max, MIN_BAR_RATIO)
        return (
          <View key={bar.key} style={styles.column}>
            <View
              accessibilityLabel={`${bar.label} ${bar.value}`}
              style={[
                styles.bar,
                { height: ratio * (height - BAR_LABEL_HEIGHT) },
                bar.highlighted ? styles.barHighlighted : styles.barIdle,
              ]}
            />
            <Text
              style={[styles.label, bar.highlighted && styles.labelHighlighted]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {bar.label}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

const BAR_LABEL_HEIGHT = 22

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs + 1 },
  column: { flex: 1, alignItems: 'center', gap: space.xs + 2 },
  bar: { width: '100%', borderRadius: 5 },
  barIdle: { backgroundColor: brand[100] },
  barHighlighted: { backgroundColor: colors.accent },
  label: { ...typography.mono, fontSize: 11, color: colors.inkMuted },
  labelHighlighted: { color: colors.ink, fontWeight: '600' },
})
