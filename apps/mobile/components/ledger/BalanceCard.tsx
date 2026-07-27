import { Amount, Card, ProgressBar } from '@/components/ui'
import { colors, space, typography } from '@/lib/theme'
import { formatMinorGrouped } from '@blocktally/core'
import { StyleSheet, Text, View } from 'react-native'

export interface OverallBudget {
  limitMinor: number
  /** Spend inside the budget's own window — budgets may use their own startDay. */
  spentMinor: number
}

export interface BalanceCardProps {
  netMinor: number
  incomeMinor: number
  expenseMinor: number
  /** Overall monthly budget, or `null` when the user has not set one. */
  budget: OverallBudget | null
  currencySymbol: string
}

/**
 * §06 screen 02 — the hero card. It folds the budget remainder into the balance
 * so the card answers "还能花多少", not just "结余是多少".
 */
export function BalanceCard({
  netMinor,
  incomeMinor,
  expenseMinor,
  budget,
  currencySymbol,
}: BalanceCardProps) {
  const remainingMinor = budget === null ? null : budget.limitMinor - budget.spentMinor
  const usedRatio =
    budget === null || budget.limitMinor === 0 ? 0 : budget.spentMinor / budget.limitMinor
  const overspent = remainingMinor !== null && remainingMinor < 0

  return (
    <Card tone="accent" hero>
      <Text style={styles.label}>本月结余</Text>
      <Amount
        minor={netMinor}
        tone="inverse"
        size="display"
        symbol={currencySymbol}
        style={styles.net}
      />

      <View style={styles.tiles}>
        <Tile label="收入" minor={incomeMinor} highlighted />
        <Tile label="支出" minor={expenseMinor} />
      </View>

      {budget === null ? (
        <Text style={styles.budgetHint}>还没设月预算 · 在「预算」里设一个</Text>
      ) : (
        <View style={styles.budget}>
          <View style={styles.budgetRow}>
            <Text style={styles.budgetLabel}>
              月预算 {currencySymbol}
              {formatMinorGrouped(budget.limitMinor)}
            </Text>
            <Text style={styles.budgetValue}>
              {overspent ? '已超支 ' : '还能花 '}
              {formatMinorGrouped(Math.abs(remainingMinor ?? 0))}
            </Text>
          </View>
          <ProgressBar ratio={usedRatio} tone="onAccent" height={6} onDark />
        </View>
      )}
    </Card>
  )
}

function Tile({
  label,
  minor,
  highlighted = false,
}: {
  label: string
  minor: number
  highlighted?: boolean
}) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Amount
        minor={minor}
        tone="inverse"
        size="md"
        style={highlighted ? styles.tileHighlight : undefined}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  label: { ...typography.label, fontWeight: '400', color: colors.onAccentMuted },
  net: { color: colors.onAccent, marginTop: space.sm, marginBottom: space.lg },
  tiles: { flexDirection: 'row', gap: space.sm + 2 },
  tile: {
    flex: 1,
    backgroundColor: colors.overlayOnAccent,
    borderRadius: 12,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.md,
    gap: space.xs,
  },
  tileLabel: { ...typography.caption, color: colors.onAccentMuted },
  tileHighlight: { color: colors.highlightOnAccent },
  budget: { marginTop: space.lg, gap: space.sm - 1 },
  budgetRow: { flexDirection: 'row', justifyContent: 'space-between' },
  budgetLabel: { ...typography.caption, color: colors.onAccentMuted },
  budgetValue: { ...typography.mono, color: colors.onAccentMuted },
  budgetHint: { ...typography.caption, color: colors.onAccentMuted, marginTop: space.lg },
})
