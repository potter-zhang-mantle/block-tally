import { colors, radius, space, typography } from '@/lib/theme'
import { Pressable, StyleSheet, Text, View } from 'react-native'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Hug the content instead of filling the row — used in the add-txn header. */
  compact?: boolean
  accessibilityLabel?: string
}

/** §05 分段控件 — 支出 / 收入 / 转账, 月 / 年. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  accessibilityLabel,
}: SegmentedProps<T>) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, compact && styles.trackCompact]}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Pressable
            testID={`segmented-${String(option.value)}`}
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              compact ? styles.segmentCompact : styles.segmentFill,
              selected && styles.segmentSelected,
            ]}
          >
            <Text style={[styles.label, selected ? styles.labelSelected : styles.labelIdle]}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.sunken,
    borderRadius: radius.pill,
    padding: space.xs - 1,
  },
  trackCompact: { alignSelf: 'center' },
  segment: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    paddingVertical: space.sm + 1,
  },
  segmentFill: { flex: 1 },
  segmentCompact: { paddingHorizontal: space.lg + 2 },
  segmentSelected: { backgroundColor: colors.accent },
  label: { ...typography.bodyStrong },
  labelSelected: { color: colors.onAccent },
  labelIdle: { color: colors.inkSoft },
})
