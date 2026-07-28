import { colors, HIT_SLOP_MIN, radius, space, typography } from '@/lib/theme'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Amount } from './Amount'
import { CategoryMark } from './CategoryMark'
import { StatusBadge, type TxnBadge } from './StatusBadge'

export interface TxnRowProps {
  title: string
  /** Time and account, e.g. `12:41 · 微信`. */
  meta: string
  amountMinor: number
  isIncome: boolean
  badges?: readonly TxnBadge[]
  onPress?: () => void
}

/** §05 列表行 · 账目. Row height 64, the whole row is the hit target. */
export function TxnRow({
  title,
  meta,
  amountMinor,
  isIncome,
  badges = [],
  onPress,
}: TxnRowProps) {
  return (
    <Pressable
      testID="txn-row"
      accessibilityRole="button"
      accessibilityLabel={`${title} ${isIncome ? '收入' : '支出'} ${meta}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <CategoryMark name={title} size="md" />
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {badges.map((badge) => (
            <StatusBadge key={badge.label} label={badge.label} tone={badge.tone} />
          ))}
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Amount
        minor={amountMinor}
        tone={isIncome ? 'income' : 'expense'}
        signed
        size="md"
      />
    </Pressable>
  )
}

/** Day separator with the day's net, as in §06 screen 02. */
export function TxnDayHeader({ label, netMinor }: { label: string; netMinor: number }) {
  return (
    <View style={styles.dayHeader}>
      <Text style={styles.dayLabel}>{label}</Text>
      <Amount
        minor={netMinor}
        tone={netMinor >= 0 ? 'income' : 'muted'}
        signed={netMinor !== 0}
        size="sm"
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    minHeight: HIT_SLOP_MIN + 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.row,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowPressed: { backgroundColor: colors.canvas },
  body: { flex: 1, gap: 3 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm - 2 },
  title: { ...typography.bodyStrong, color: colors.ink, flexShrink: 1 },
  meta: { ...typography.caption, color: colors.inkMuted },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.xs,
    paddingTop: space.sm - 2,
    paddingBottom: space.xs,
  },
  dayLabel: { ...typography.caption, color: colors.inkMuted },
})
