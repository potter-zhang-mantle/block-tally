import { colors, radius, space, typography } from '@/lib/theme'
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'

export interface ChipProps {
  label: string
  selected?: boolean
  onPress?: () => void
}

/** §05 Chip — period and filter selectors. */
export function Chip({ label, selected = false, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipSelected : styles.chipIdle]}
    >
      <Text style={[styles.label, selected ? styles.labelSelected : styles.labelIdle]}>
        {label}
      </Text>
    </Pressable>
  )
}

export interface ChipOption<T extends string> {
  value: T
  label: string
}

export interface ChipRowProps<T extends string> {
  options: ReadonlyArray<ChipOption<T>>
  value: T
  onChange: (value: T) => void
}

export function ChipRow<T extends string>({ options, value, onChange }: ChipRowProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: space.md + 1,
    paddingVertical: space.sm - 1,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipIdle: { backgroundColor: colors.surface, borderColor: colors.border },
  label: { ...typography.label },
  labelSelected: { color: colors.onAccent },
  labelIdle: { color: colors.inkSoft, fontWeight: '400' },
  row: { gap: space.sm, paddingRight: space.screen },
})
