import { colors, radius, space, typography } from '@/lib/theme'
import { Pressable, StyleSheet, Text, View } from 'react-native'

export interface EmptyStateProps {
  title: string
  hint: string
}

/** §05 空状态 — states the next action, never just "no data". */
export function EmptyState({ title, hint }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyGlyph} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyHint}>{hint}</Text>
    </View>
  )
}

export type StatusPillTone = 'local' | 'warn'

export interface StatusPillProps {
  label: string
  tone?: StatusPillTone
}

/**
 * §06 screen 02 — 「本地 · 未同步」. Where the data lives is a permanently
 * visible state, not a line of marketing copy (设计原则 · 账本是你的).
 */
export function StatusPill({ label, tone = 'local' }: StatusPillProps) {
  return (
    <View style={[styles.pill, tone === 'warn' ? styles.pillWarn : styles.pillLocal]}>
      <View style={[styles.pillDot, tone === 'warn' ? styles.dotWarn : styles.dotLocal]} />
      <Text style={[styles.pillText, tone === 'warn' ? styles.textWarn : styles.textLocal]}>
        {label}
      </Text>
    </View>
  )
}

export type BannerTone = 'warn' | 'info'

export interface BannerProps {
  message: string
  tone?: BannerTone
}

/** §05 反馈 — the inline budget-overrun notice. Never a blocking dialog. */
export function Banner({ message, tone = 'warn' }: BannerProps) {
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, tone === 'warn' ? styles.bannerWarn : styles.bannerInfo]}
    >
      <View style={[styles.bannerDot, tone === 'warn' ? styles.dotWarn : styles.dotInfo]} />
      <Text
        style={[styles.bannerText, tone === 'warn' ? styles.textWarn : styles.textInfo]}
        numberOfLines={2}
      >
        {message}
      </Text>
    </View>
  )
}

export interface UndoToastProps {
  message: string
  actionLabel: string
  onAction: () => void
}

/**
 * §05 反馈 — the confirmation strip after a save. Carries an undo so the
 * 3-second path never needs a confirmation dialog in front of it.
 */
export function UndoToast({ message, actionLabel, onAction }: UndoToastProps) {
  return (
    <View accessibilityRole="alert" style={styles.toast}>
      <View style={styles.toastDot} />
      <Text style={styles.toastText} numberOfLines={1}>
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onAction}
        hitSlop={space.md}
      >
        <Text style={styles.toastAction}>{actionLabel}</Text>
      </Pressable>
    </View>
  )
}

const EMPTY_GLYPH = 44
const DOT = 20
const PILL_DOT = 6

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm - 2,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm + 2,
    paddingVertical: space.xs + 1,
  },
  pillLocal: { backgroundColor: colors.accentSoft },
  pillWarn: { backgroundColor: colors.warnSurface },
  pillDot: { width: PILL_DOT, height: PILL_DOT, borderRadius: radius.pill },
  dotLocal: { backgroundColor: colors.onAccentSoft },
  pillText: { ...typography.caption, fontWeight: '600' },
  textLocal: { color: colors.onAccentSoft },

  empty: {
    backgroundColor: colors.canvas,
    borderRadius: radius.card - 2,
    paddingVertical: space.xxl + 4,
    paddingHorizontal: space.xl,
    alignItems: 'center',
    gap: space.sm + 2,
  },
  emptyGlyph: {
    width: EMPTY_GLYPH,
    height: EMPTY_GLYPH,
    borderRadius: radius.card - 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.onAccentMuted,
  },
  emptyTitle: { ...typography.bodyStrong, color: colors.ink },
  emptyHint: { ...typography.label, fontWeight: '400', color: colors.inkMuted, textAlign: 'center' },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    borderRadius: radius.row,
    paddingVertical: space.md + 1,
    paddingHorizontal: space.lg,
  },
  bannerWarn: { backgroundColor: colors.warnSurface },
  bannerInfo: { backgroundColor: colors.accentSoft },
  bannerDot: { width: DOT, height: DOT, borderRadius: radius.input - 2 },
  dotWarn: { backgroundColor: colors.warn },
  dotInfo: { backgroundColor: colors.accent },
  bannerText: { ...typography.label, fontWeight: '400', flex: 1, lineHeight: 20 },
  textWarn: { color: colors.warnInk },
  textInfo: { color: colors.onAccentSoft },

  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    backgroundColor: colors.accent,
    borderRadius: radius.row,
    paddingVertical: space.md + 1,
    paddingHorizontal: space.lg,
  },
  toastDot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.pill,
    backgroundColor: colors.onAccentMuted,
  },
  toastText: { ...typography.label, flex: 1, color: colors.onAccent },
  toastAction: { ...typography.label, color: colors.onAccentMuted },
})
