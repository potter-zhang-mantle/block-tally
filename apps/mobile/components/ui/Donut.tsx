import { chartRamp, colors, space, typography } from '@/lib/theme'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'

export interface DonutSlice {
  key: string
  /** Share of the whole, 0–1. Slices are expected to sum to ≈1. */
  ratio: number
  color: string
}

export interface DonutProps {
  slices: readonly DonutSlice[]
  size?: number
  thickness?: number
  /** Centre label, e.g. 本月支出 / 4,735. */
  caption?: string
  centerLabel?: string
}

const DEFAULT_SIZE = 118
const DEFAULT_THICKNESS = 20
const FULL_TURN = -90

/**
 * §05 图表元件 — the category donut. Drawn as stroked arcs rather than wedges
 * so the ring stays crisp at small sizes.
 */
export function Donut({
  slices,
  size = DEFAULT_SIZE,
  thickness = DEFAULT_THICKNESS,
  caption,
  centerLabel,
}: DonutProps) {
  const radius = (size - thickness) / 2
  const circumference = 2 * Math.PI * radius
  let offset = 0

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.sunken}
          strokeWidth={thickness}
          fill="none"
        />
        {slices.map((slice) => {
          const length = Math.max(0, Math.min(1, slice.ratio)) * circumference
          const dashOffset = -offset
          offset += length
          return (
            <Circle
              key={slice.key}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={slice.color}
              strokeWidth={thickness}
              fill="none"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={dashOffset}
              originX={size / 2}
              originY={size / 2}
              rotation={FULL_TURN}
            />
          )
        })}
      </Svg>

      {(caption || centerLabel) && (
        <View style={styles.center} pointerEvents="none">
          {caption ? <Text style={styles.caption}>{caption}</Text> : null}
          {centerLabel ? (
            <Text testID="donut-center-label" style={styles.centerLabel}>
              {centerLabel}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  )
}

/** Assigns the brand ramp to slices in descending order, greying out the tail. */
export function toDonutSlices(
  entries: readonly { key: string; ratio: number }[],
): DonutSlice[] {
  return entries.map((entry, index) => ({
    ...entry,
    color: chartRamp[Math.min(index, chartRamp.length - 1)]!,
  }))
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs / 2,
  },
  caption: { fontSize: 11, color: colors.inkMuted },
  centerLabel: { ...typography.amountSm, fontSize: 15, fontWeight: '600', color: colors.ink },
})
