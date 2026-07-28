import { colors, HIT_SLOP_MIN, radius, space, typography } from '@/lib/theme'
import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

export interface ListGroupProps {
  children: ReactNode
  /** Optional caption above the group. */
  title?: string
}

/**
 * §06 screen 11 — a rounded card containing hairline-separated rows.
 *
 * Callers pass conditional rows (`cond ? <ListRow/> : null`), so the child list
 * changes length between renders. `Children.toArray` drops the nulls and gives
 * each survivor a key derived from its position in the original element list,
 * which stays stable across those changes — an array index would not.
 */
export function ListGroup({ children, title }: ListGroupProps) {
  const rows = Children.toArray(children)

  return (
    <View style={styles.wrapper}>
      {title ? <Text style={styles.groupTitle}>{title}</Text> : null}
      <View style={styles.group}>
        {rows.map((row, index) => (
          <Fragment key={isKeyed(row) ? row.key : index}>
            {index > 0 ? <View style={styles.separator} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  )
}

function isKeyed(node: ReactNode): node is ReactElement & { key: string } {
  return isValidElement(node) && node.key !== null
}

export interface ListRowProps {
  label: string
  /** Right-aligned secondary text, e.g. `CNY` or `24 个`. */
  value?: string
  /** Emphasises the value in brand green — used for `免费 · 无限制`. */
  valueTone?: 'muted' | 'accent'
  /** Replaces the chevron, e.g. with a Toggle. */
  trailing?: ReactNode
  destructive?: boolean
  onPress?: () => void
  /** Stable hook for E2E. Prefer this over matching the Chinese label. */
  testID?: string
}

export function ListRow({
  label,
  value,
  valueTone = 'muted',
  trailing,
  destructive = false,
  onPress,
  testID,
}: ListRowProps) {
  const content = (
    <>
      <Text style={[styles.label, destructive && styles.labelDestructive]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={valueTone === 'accent' ? styles.valueAccent : styles.value}>{value}</Text>
      ) : null}
      {trailing ?? (onPress ? <Text style={styles.chevron}>›</Text> : null)}
    </>
  )

  if (!onPress) return <View testID={testID} style={styles.row}>{content}</View>

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label} ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: space.sm },
  groupTitle: { ...typography.label, fontWeight: '400', color: colors.inkMuted, paddingLeft: space.xs },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.card + 4,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  separator: { height: 1, backgroundColor: colors.canvas },
  row: {
    minHeight: HIT_SLOP_MIN + 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md + 2,
    paddingHorizontal: space.lg,
  },
  rowPressed: { backgroundColor: colors.canvas },
  label: { ...typography.body, color: colors.ink, flex: 1 },
  labelDestructive: { color: colors.danger, fontWeight: '600' },
  value: { ...typography.label, fontWeight: '400', color: colors.inkMuted },
  valueAccent: { ...typography.caption, fontWeight: '600', color: colors.onAccentSoft },
  chevron: { fontSize: 14, color: colors.faint },
})
