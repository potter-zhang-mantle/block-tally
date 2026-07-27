import { BudgetEditor, type BudgetEditorTarget } from '@/components/ledger/BudgetEditor'
import { Amount, Card, CategoryMark, EmptyState, ProgressBar } from '@/components/ui'
import { currencySymbol } from '@/lib/currency'
import { daysRemaining } from '@/lib/format'
import {
  useBudgets,
  useCategories,
  useLedgerPeriod,
  usePeriodTxns,
  useSettings,
} from '@/lib/queries'
import { colors, space, typography } from '@/lib/theme'
import { toLedgerTxns } from '@/lib/txn'
import { budgetProgress, formatMinorGrouped } from '@blocktally/core'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

const OVERSPENT_RATIO = 1

/**
 * §06 screen 09 — 预算.
 * The hero states 还能花多少 and 日均可花, because a remaining figure changes
 * behaviour in a way that a used-percentage does not.
 */
export default function BudgetScreen() {
  const [editing, setEditing] = useState<BudgetEditorTarget | null>(null)
  const { startDay, window } = useLedgerPeriod()

  const settingsQuery = useSettings()
  const budgetsQuery = useBudgets()
  const categoriesQuery = useCategories('expense')
  const txnsQuery = usePeriodTxns(window)

  const txns = toLedgerTxns(txnsQuery.data ?? [])
  const budgets = budgetsQuery.data ?? []
  const progress = budgetProgress(txns, budgets, { monthDate: new Date() })

  const overall = budgets.find((budget) => budget.categoryId === null)
  const overallProgress = progress.find((row) => row.categoryId === null)
  const categoryRows = progress.filter((row) => row.categoryId !== null)
  const names = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]))
  const symbol = currencySymbol(settingsQuery.data?.baseCurrency)

  const daysLeft = daysRemaining(window.endMs)
  const remainingMinor = overallProgress
    ? overallProgress.limit - overallProgress.spent
    : null
  const dailyAllowanceMinor =
    remainingMinor !== null && daysLeft > 0 ? Math.floor(remainingMinor / daysLeft) : null

  const budgetedCategoryIds = new Set(categoryRows.map((row) => row.categoryId))
  const unbudgeted = (categoriesQuery.data ?? []).filter((c) => !budgetedCategoryIds.has(c.id))

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>预算</Text>
          <Text style={styles.headerMeta}>记账月 每月 {startDay} 日起</Text>
        </View>

        {overall ? (
          <Card tone="accent" hero>
            <View style={styles.heroLine}>
              <Text style={styles.heroLabel}>本期总预算</Text>
              <Text style={styles.heroLabel}>还剩 {daysLeft} 天</Text>
            </View>
            <View style={styles.heroAmount}>
              <Amount
                minor={remainingMinor ?? 0}
                tone="inverse"
                size="lg"
                symbol={symbol}
              />
              <Text style={styles.heroTotal}> / {formatMinorGrouped(overall.amountMinor)}</Text>
            </View>
            <ProgressBar ratio={overallProgress?.ratio ?? 0} tone="onAccent" onDark />
            <Text style={styles.heroHint}>
              {dailyAllowanceMinor === null || dailyAllowanceMinor < 0
                ? '本期预算已用完，剩下的每一笔都在超支。'
                : `日均还能花 ${symbol}${formatMinorGrouped(dailyAllowanceMinor)}。`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="修改总预算"
              onPress={() =>
                setEditing({
                  budgetId: overall.id,
                  categoryId: null,
                  amountMinor: overall.amountMinor,
                })
              }
              hitSlop={space.sm}
            >
              <Text style={styles.heroAction}>修改总预算</Text>
            </Pressable>
          </Card>
        ) : (
          <Card>
            <EmptyState title="还没设总预算" hint="定一个月度上限，首页就能告诉你还能花多少。" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="设置总预算"
              onPress={() => setEditing({ categoryId: null, amountMinor: 0 })}
              style={styles.setupButton}
            >
              <Text style={styles.setupLabel}>设置总预算</Text>
            </Pressable>
          </Card>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>分类预算</Text>
          {unbudgeted.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="添加分类预算"
              hitSlop={space.md}
              onPress={() =>
                setEditing({ categoryId: unbudgeted[0]!.id, amountMinor: 0 })
              }
            >
              <Text style={styles.addAction}>+ 添加</Text>
            </Pressable>
          ) : null}
        </View>

        {categoryRows.map((row) => {
          const overspent = row.ratio > OVERSPENT_RATIO
          const diff = row.limit - row.spent
          return (
            <Pressable
              key={row.budgetId}
              accessibilityRole="button"
              accessibilityLabel={`编辑 ${names.get(row.categoryId ?? '') ?? ''} 预算`}
              onPress={() =>
                setEditing({
                  budgetId: row.budgetId,
                  categoryId: row.categoryId,
                  amountMinor: row.limit,
                })
              }
            >
              <Card tone={overspent ? 'warn' : 'surface'} style={styles.budgetCard}>
                <View style={styles.budgetHead}>
                  <CategoryMark
                    name={names.get(row.categoryId ?? '') ?? '未分类'}
                    size="sm"
                    tone={overspent ? 'warn' : 'default'}
                  />
                  <Text style={styles.budgetName}>
                    {names.get(row.categoryId ?? '') ?? '未分类'}
                  </Text>
                  <Text style={[styles.budgetDelta, overspent && styles.budgetDeltaWarn]}>
                    {overspent ? '超 ' : '剩 '}
                    {formatMinorGrouped(Math.abs(diff))}
                  </Text>
                </View>
                <ProgressBar ratio={row.ratio} tone={overspent ? 'warn' : 'accent'} />
                <View style={styles.budgetFoot}>
                  <Text style={styles.budgetFootText}>{formatMinorGrouped(row.spent)}</Text>
                  <Text style={styles.budgetFootText}>
                    预算 {formatMinorGrouped(row.limit)}
                  </Text>
                </View>
              </Card>
            </Pressable>
          )
        })}

        {unbudgeted.length > 0 ? (
          <View style={styles.unbudgeted}>
            <Text style={styles.unbudgetedText}>
              {unbudgeted
                .slice(0, 3)
                .map((c) => c.name)
                .join('、')}
              {unbudgeted.length > 3 ? ` 等 ${unbudgeted.length} 类` : ''}还没设预算
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {editing ? (
        <BudgetEditor
          target={editing}
          categories={categoriesQuery.data ?? []}
          currencySymbol={symbol}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: space.screen, paddingBottom: space.xxxl, gap: space.sm },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    paddingTop: space.sm - 2,
    paddingBottom: space.md + 2,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },
  headerMeta: { ...typography.label, fontWeight: '400', color: colors.inkSoft },

  heroLine: { flexDirection: 'row', justifyContent: 'space-between' },
  heroLabel: { ...typography.label, fontWeight: '400', color: colors.onAccentMuted },
  heroAmount: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: space.md,
    marginBottom: space.md,
  },
  heroTotal: { ...typography.amount, fontSize: 18, color: colors.onAccentMuted },
  heroHint: {
    ...typography.label,
    fontWeight: '400',
    color: colors.onAccentMuted,
    marginTop: space.md,
    lineHeight: 20,
  },
  heroAction: {
    ...typography.label,
    color: colors.highlightOnAccent,
    marginTop: space.md,
  },
  setupButton: { alignItems: 'center', paddingTop: space.lg },
  setupLabel: { ...typography.bodyStrong, color: colors.accent },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
  sectionTitle: { ...typography.bodyStrong, color: colors.ink },
  addAction: { ...typography.label, color: colors.onAccentSoft },

  budgetCard: { gap: space.sm + 2, padding: space.md + 2 },
  budgetHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2 },
  budgetName: { ...typography.bodyStrong, color: colors.ink, flex: 1 },
  budgetDelta: { ...typography.amountSm, fontSize: 14, color: colors.inkSoft },
  budgetDeltaWarn: { color: colors.warn, fontWeight: '600' },
  budgetFoot: { flexDirection: 'row', justifyContent: 'space-between' },
  budgetFootText: { ...typography.mono, color: colors.inkMuted },

  unbudgeted: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    borderRadius: 14,
    padding: space.lg,
    alignItems: 'center',
  },
  unbudgetedText: { ...typography.label, fontWeight: '400', color: colors.inkMuted },
})
