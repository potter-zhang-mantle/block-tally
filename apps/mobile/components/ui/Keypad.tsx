import { colors, motion, radius, space, typography } from '@/lib/theme'
import type { AmountKey } from '@blocktally/core'
import { Pressable, StyleSheet, Text, View } from 'react-native'

const KEY_HEIGHT = 58
const GAP = space.sm

/** Digit grid is three columns wide; the fourth column is utilities + save. */
const GRID_FLEX = 3
const UTILITY_FLEX = 1

export interface KeypadProps {
  onKey: (key: AmountKey) => void
  onSave: () => void
  /** Label for the date key — `今天` / `昨天` / an explicit date. */
  dateLabel: string
  onDatePress: () => void
  saveLabel?: string
  saveDisabled?: boolean
}

/**
 * §06 screen 03. Save spans the bottom two rows of column four so it lives
 * permanently under the thumb and never scrolls away.
 *
 *   1 2 3 | ⌫
 *   4 5 6 | +
 *   7 8 9 | 保存
 *   今 0 . | (span)
 */
export function Keypad({
  onKey,
  onSave,
  dateLabel,
  onDatePress,
  saveLabel = '保存',
  saveDisabled = false,
}: KeypadProps) {
  return (
    <View style={styles.pad}>
      <View style={styles.section}>
        <View style={styles.grid}>
          <DigitRow keys={['1', '2', '3']} onKey={onKey} />
          <DigitRow keys={['4', '5', '6']} onKey={onKey} />
        </View>
        <View style={styles.utilityColumn}>
          <PadKey label="⌫" a11yLabel="退格" variant="muted" onPress={() => onKey('backspace')} />
          <PadKey label="+" a11yLabel="累加" variant="muted" onPress={() => onKey('plus')} />
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.grid}>
          <DigitRow keys={['7', '8', '9']} onKey={onKey} />
          <View style={styles.row}>
            <PadKey
              label={dateLabel}
              a11yLabel={`日期 ${dateLabel}`}
              variant="word"
              onPress={onDatePress}
            />
            <PadKey label="0" a11yLabel="0" variant="digit" onPress={() => onKey('0')} />
            <PadKey label="." a11yLabel="小数点" variant="digit" onPress={() => onKey('.')} />
          </View>
        </View>

        <Pressable
          testID="keypad-save"
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          accessibilityState={{ disabled: saveDisabled }}
          disabled={saveDisabled}
          onPress={onSave}
          style={({ pressed }) => [
            styles.save,
            saveDisabled && styles.saveDisabled,
            pressed && !saveDisabled && { transform: [{ scale: motion.pressScale }] },
          ]}
        >
          <Text style={[styles.saveLabel, saveDisabled && styles.saveLabelDisabled]}>
            {saveLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  )
}

function DigitRow({
  keys,
  onKey,
}: {
  keys: readonly AmountKey[]
  onKey: (key: AmountKey) => void
}) {
  return (
    <View style={styles.row}>
      {keys.map((key) => (
        <PadKey key={key} label={key} a11yLabel={key} variant="digit" onPress={() => onKey(key)} />
      ))}
    </View>
  )
}

interface PadKeyProps {
  label: string
  a11yLabel: string
  variant: 'digit' | 'muted' | 'word'
  onPress: () => void
}

function PadKey({ label, a11yLabel, variant, onPress }: PadKeyProps) {
  return (
    <Pressable
      testID={`keypad-key-${a11yLabel}`}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        variant === 'muted' ? styles.keyMuted : styles.keySurface,
        pressed && styles.keyPressed,
      ]}
    >
      <Text style={variant === 'word' ? styles.keyWord : styles.keyGlyph} allowFontScaling={false}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pad: {
    backgroundColor: colors.sunken,
    paddingHorizontal: space.md - 2,
    paddingTop: space.md,
    gap: GAP,
  },
  section: { flexDirection: 'row', gap: GAP },
  grid: { flex: GRID_FLEX, gap: GAP },
  utilityColumn: { flex: UTILITY_FLEX, gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  key: {
    flex: 1,
    height: KEY_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.row,
  },
  keySurface: { backgroundColor: colors.surface },
  keyMuted: { backgroundColor: colors.sunkenStrong },
  keyPressed: { opacity: 0.72 },
  keyGlyph: { ...typography.displayAmount, fontSize: 24, fontWeight: '400', color: colors.ink },
  keyWord: { ...typography.bodyStrong, fontSize: 14, color: colors.inkSoft },
  save: {
    flex: UTILITY_FLEX,
    borderRadius: radius.row,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveDisabled: { backgroundColor: colors.sunkenStrong },
  saveLabel: { ...typography.titleSm, fontWeight: '700', color: colors.onAccent },
  saveLabelDisabled: { color: colors.inkMuted },
})
