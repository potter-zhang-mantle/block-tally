import { colors, space, typography } from '@/lib/theme'
import type { TxnSource, TxnStatus } from '@blocktally/core'
import { StyleSheet, Text } from 'react-native'

/** Badge vocabulary maps 1:1 onto `txn.status` / `txn.source` (§07 与 TRD 的对应). */
export type BadgeTone = 'pending' | 'ai' | 'import' | 'chain' | 'duplicate' | 'neutral'

const BADGE_RADIUS = 6

export interface StatusBadgeProps {
  label: string
  tone: BadgeTone
}

export function StatusBadge({ label, tone }: StatusBadgeProps) {
  return <Text style={[styles.badge, toneStyles[tone]]}>{label}</Text>
}

export interface TxnBadge {
  label: string
  tone: BadgeTone
}

/**
 * Derives the badges a txn row should carry. `pending` outranks provenance:
 * an unconfirmed row must read as "needs you" before it reads as "from AI".
 */
export function txnBadges(params: { status: TxnStatus; source: TxnSource }): TxnBadge[] {
  const badges: TxnBadge[] = []
  if (params.status === 'pending') badges.push({ label: '待确认', tone: 'pending' })

  if (params.source === 'ai_text' || params.source === 'ai_voice')
    badges.push({ label: 'AI', tone: 'ai' })
  else if (params.source === 'csv_import') badges.push({ label: '导入', tone: 'import' })
  else if (params.source === 'chain') badges.push({ label: '链上', tone: 'chain' })

  return badges
}

const styles = StyleSheet.create({
  badge: {
    ...typography.caption,
    fontWeight: '600',
    overflow: 'hidden',
    borderRadius: BADGE_RADIUS,
    paddingHorizontal: space.sm - 1,
    paddingVertical: space.xs - 2,
  },
})

const toneStyles = StyleSheet.create({
  pending: { backgroundColor: colors.warnSurface, color: colors.warn },
  ai: { backgroundColor: colors.accentSoft, color: colors.onAccentSoft },
  import: { backgroundColor: colors.sunken, color: colors.inkSoft },
  chain: { backgroundColor: colors.chainSurface, color: colors.chainInk },
  duplicate: { backgroundColor: colors.dangerSurface, color: colors.danger },
  neutral: { backgroundColor: colors.sunken, color: colors.inkSoft },
})
