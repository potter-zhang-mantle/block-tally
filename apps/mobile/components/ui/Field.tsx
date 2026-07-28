import { colors, HIT_SLOP_MIN, radius, space, typography } from '@/lib/theme'
import { useState } from 'react'
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

export interface FieldProps {
  label: string
  value: string
  onChangeText: (value: string) => void
  placeholder?: string
  keyboardType?: KeyboardTypeOptions
  /** Renders the value in tabular mono — use for money and identifiers. */
  numeric?: boolean
  maxLength?: number
  /** Validation message; turns the border red and is announced to a11y. */
  error?: string
  /** Stable hook for E2E. Prefer this over matching the Chinese label. */
  testID?: string
  style?: StyleProp<ViewStyle>
}

/** §05 表单. The focus ring is the brand green, matching the design's caret. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  numeric = false,
  maxLength,
  error,
  testID,
  style,
}: FieldProps) {
  const [focused, setFocused] = useState(false)

  return (
    <View style={[styles.field, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        keyboardType={keyboardType}
        maxLength={maxLength}
        style={[
          styles.input,
          numeric && styles.inputNumeric,
          focused && styles.inputFocused,
          Boolean(error) && styles.inputError,
        ]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

export interface ToggleProps {
  value: boolean
  onValueChange: (value: boolean) => void
  accessibilityLabel: string
}

const TRACK_WIDTH = 50
const TRACK_HEIGHT = 30
const KNOB = 24
const TRACK_PAD = 3

/** Padding that lifts the 30pt switch to the 44pt minimum hit target. */
const TOGGLE_HIT_SLOP = (HIT_SLOP_MIN - TRACK_HEIGHT) / 2

/** §05 表单 — the on/off switch, styled to the design rather than the platform. */
export function Toggle({ value, onValueChange, accessibilityLabel }: ToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={TOGGLE_HIT_SLOP}
      onPress={() => onValueChange(!value)}
      style={[styles.track, value ? styles.trackOn : styles.trackOff]}
    >
      <View style={styles.knob} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  label: { ...typography.label, color: colors.inkSoft },
  input: {
    minHeight: HIT_SLOP_MIN,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    paddingHorizontal: space.lg - 2,
    paddingVertical: space.md + 1,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: 15,
  },
  inputNumeric: { ...typography.amount, fontSize: 15, color: colors.ink },
  inputFocused: { borderColor: colors.accent },
  inputError: { borderColor: colors.danger },
  error: { ...typography.caption, color: colors.danger },

  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: radius.pill,
    padding: TRACK_PAD,
    flexDirection: 'row',
  },
  trackOn: { backgroundColor: colors.accent, justifyContent: 'flex-end' },
  trackOff: { backgroundColor: colors.border, justifyContent: 'flex-start' },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
})
