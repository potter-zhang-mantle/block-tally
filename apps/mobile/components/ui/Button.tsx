import { colors, HIT_SLOP_MIN, motion, radius, space, typography } from '@/lib/theme'
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger'
export type ButtonSize = 'lg' | 'md'

export interface ButtonProps {
  label: string
  onPress: () => void
  variant?: ButtonVariant
  size?: ButtonSize
  disabled?: boolean
  /** Renders full-width; the default for the thumb-zone primary action. */
  block?: boolean
  accessibilityLabel?: string
  /** Stable hook for E2E. Prefer this over matching the Chinese label. */
  testID?: string
  style?: StyleProp<ViewStyle>
}

/** §05 按钮. Disabled always wins over the variant's colours. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  disabled = false,
  block = true,
  accessibilityLabel,
  testID,
  style,
}: ButtonProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[size],
        block && styles.block,
        disabled ? styles.disabled : styles[variant],
        pressed && !disabled && { transform: [{ scale: motion.pressScale }] },
        style,
      ]}
    >
      <Text
        style={[
          size === 'lg' ? styles.labelLg : styles.labelMd,
          disabled ? styles.labelDisabled : labelStyles[variant],
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  )
}

/** Two buttons side by side, each taking half the row (§05). */
export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card - 2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  block: { alignSelf: 'stretch' },
  lg: { minHeight: HIT_SLOP_MIN + 12, paddingVertical: space.lg, paddingHorizontal: space.xl },
  md: { minHeight: HIT_SLOP_MIN, paddingVertical: space.md, paddingHorizontal: space.lg },

  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.accentSoft },
  outline: { backgroundColor: colors.surface, borderColor: colors.border },
  danger: { backgroundColor: colors.surface, borderColor: colors.dangerBorder },
  disabled: { backgroundColor: colors.canvas },

  labelLg: { ...typography.titleSm, fontWeight: '700' },
  labelMd: { ...typography.bodyStrong },
  labelDisabled: { color: colors.inkMuted },

  row: { flexDirection: 'row', gap: space.md },
})

const labelStyles = StyleSheet.create({
  primary: { color: colors.onAccent },
  secondary: { color: colors.accent },
  outline: { color: colors.ink },
  danger: { color: colors.danger },
})
