import {
  Amount,
  BarChart,
  Card,
  Donut,
  EmptyState,
  ProgressBar,
  Segmented,
  toDonutSlices,
  type Bar,
} from '@/components/ui'
import { EVENTS, track } from '@/lib/analytics'
import { currencySymbol } from '@/lib/currency'
import { monthNumberLabel, shortMonthLabel } from '@/lib/format'
import {
  useBudgets,
  useCategories,
  useLedgerPeriod,
  useSettings,
  useTxnsInRange,
} from '@/lib/queries'
import { colors, space, typography } from '@/lib/theme'
import { toLedgerTxns } from '@/lib/txn'
import {
  budgetProgress,
  categoryBreakdownInWindow,
  formatMinorGrouped,
  periodWindow,
  summarizeWindow,
  trend,
  type PeriodWindow,
} from '@blocktally/core'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

type Range = 'month' | 'year'

const RANGE_OPTIONS = [
  { value: 'month' as const, label: '月' },
  { value: 'year' as const, label: '年' },
]

const TREND_MONTHS = 6
const YEAR_MONTHS = 12
/** The donut collapses everything past this rank into 其他. */
const MAX_DONUT_SLICES = 5
const OVERSPENT_RATIO = 1
/** Mid-month anchor: far enough from either edge that clamping never shifts it. */
const MONTH_ANCHOR_DAY = 15

/** Whole currency units, grouped — the donut centre has no room for decimals. */
function wholeUnitsLabel(minor: number): string {
  return formatMinorGrouped(minor).split('.')[0] ?? '0'
}

/**
 * The window the occupancy donut and totals cover. 月 is the current accounting
 * month; 年 is the same span the trend chart shows, so the two always agree.
 */
function historyWindow(
  startDay: number,
  monthsBack: number,
  now: Date,
): PeriodWindow {
  const anchor = new Date(now.getFullYear(), now.getMonth() - monthsBack, MONTH_ANCHOR_DAY)
  return periodWindow(startDay, anchor)
}

/** §06 screen 08 — 报表. Everything reads `base_amount_minor`: one currency. */
export default function StatsScreen() {
  const [range, setRange] = useState<Range>('month')

  // Focus rather than mount: the tab stays mounted after its first visit, so a
  // mount-only event would count one 报表 view per app launch.
  useFocusEffect(
    useCallback(() => {
      track(EVENTS.reportViewed, { range })
    }, [range]),
  )
  const { startDay, window } = useLedgerPeriod()

  const settingsQuery = useSettings()
  const categoriesQuery = useCategories()
  const budgetsQuery = useBudgets()

  const now = new Date()
  const months = range === 'month' ? TREND_MONTHS : YEAR_MONTHS
  const trendStartMs = historyWindow(startDay, months - 1, now).startMs

  const historyQuery = useTxnsInRange(trendStartMs, window.endMs)
  const history = toLedgerTxns(historyQuery.data ?? [])

  // 月 reports on the current accounting month; 年 reports on the whole span the
  // trend chart draws, so the donut can never contradict the bars beside it.
  const reportWindow: PeriodWindow =
    range === 'month' ? window : { startMs: trendStartMs, endMs: window.endMs, label: `last-${months}-months` }

  const summary = summarizeWindow(history, reportWindow)
  const breakdown = categoryBreakdownInWindow(history, reportWindow, 'expense')
  const series = trend(history, { months, startDay })
  // Budgets are monthly by definition, so execution always reads the month.
  const progress = budgetProgress(history, budgetsQuery.data ?? [], { monthDate: now })

  const names = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]))
  const symbol = currencySymbol(settingsQuery.data?.baseCurrency)

  const legend = collapseTail(breakdown, names)
  const slices = toDonutSlices(legend.map((row) => ({ key: row.key, ratio: row.ratio })))

  // At 12 columns there is no room for the 月 suffix.
  const labelFor = months > TREND_MONTHS ? monthNumberLabel : shortMonthLabel
  const bars: Bar[] = series.map((point, index) => ({
    key: point.month,
    label: labelFor(point.month),
    value: point.expense,
    highlighted: index === series.length - 1,
  }))

  const previous = series[series.length - 2]
  const current = series[series.length - 1]
  const delta =
    previous && current && previous.expense > 0
      ? ((current.expense - previous.expense) / previous.expense) * 100
      : null

  const categoryBudgets = progress.filter((row) => row.categoryId !== null)
  const spentCaption = range === 'month' ? '本月支出' : `近 ${months} 个月支出`
  const spentLabel = wholeUnitsLabel(summary.expense)

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>报表</Text>
          <Segmented
            options={RANGE_OPTIONS}
            value={range}
            onChange={setRange}
            compact
            accessibilityLabel="统计范围"
          />
        </View>

        {breakdown.length === 0 ? (
          <EmptyState
            title={range === 'month' ? '本月还没有支出' : '这段时间还没有支出'}
            hint="记几笔之后，这里会显示分类占比与趋势。"
          />
        ) : (
          <Card style={styles.donutCard}>
            <Donut slices={slices} caption={spentCaption} centerLabel={spentLabel} />
            <View style={styles.legend}>
              {legend.map((row, index) => (
                <View key={row.key} style={styles.legendRow}>
                  <View style={[styles.swatch, { backgroundColor: slices[index]!.color }]} />
                  <Text style={styles.legendName} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <Amount minor={row.total} tone="muted" size="sm" />
                </View>
              ))}
            </View>
          </Card>
        )}

        <Card style={styles.block}>
          <View style={styles.blockHeader}>
            <Text style={styles.blockTitle}>近 {months} 个月支出</Text>
            {delta === null ? null : (
              <Text style={styles.delta}>
                较上月{' '}
                <Text style={delta <= 0 ? styles.deltaDown : styles.deltaUp}>
                  {delta > 0 ? '+' : ''}
                  {delta.toFixed(1)}%
                </Text>
              </Text>
            )}
          </View>
          <BarChart bars={bars} />
        </Card>

        <Card style={styles.block}>
          <Text style={styles.blockTitle}>本月预算执行</Text>
          {categoryBudgets.length === 0 ? (
            <Text style={styles.hint}>还没设分类预算。在「预算」里加一个。</Text>
          ) : (
            categoryBudgets.map((row) => {
              const overspent = row.ratio > OVERSPENT_RATIO
              return (
                <View key={row.budgetId} style={styles.budgetRow}>
                  <View style={styles.budgetLine}>
                    <Text style={styles.budgetName}>
                      {names.get(row.categoryId ?? '') ?? '未分类'}
                    </Text>
                    <Text style={[styles.budgetValue, overspent && styles.budgetValueWarn]}>
                      {symbol}
                      {formatMinorGrouped(row.spent)} / {formatMinorGrouped(row.limit)}
                    </Text>
                  </View>
                  <ProgressBar ratio={row.ratio} tone={overspent ? 'warn' : 'accent'} />
                </View>
              )
            })
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  )
}

interface LegendRow {
  key: string
  name: string
  total: number
  ratio: number
}

/** Keeps the donut readable by folding the long tail into a single 其他 slice. */
function collapseTail(
  breakdown: readonly { categoryId: string; total: number; ratio: number }[],
  names: ReadonlyMap<string, string>,
): LegendRow[] {
  const head = breakdown.slice(0, MAX_DONUT_SLICES - 1).map((row) => ({
    key: row.categoryId,
    name: names.get(row.categoryId) ?? '未分类',
    total: row.total,
    ratio: row.ratio,
  }))
  const tail = breakdown.slice(MAX_DONUT_SLICES - 1)
  if (tail.length === 0) return head

  return [
    ...head,
    {
      key: '__other__',
      name: '其他',
      total: tail.reduce((sum, row) => sum + row.total, 0),
      ratio: tail.reduce((sum, row) => sum + row.ratio, 0),
    },
  ]
}

const SWATCH = 9

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: space.screen, paddingBottom: space.xxxl, gap: space.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    paddingTop: space.sm - 2,
    paddingBottom: space.md + 2,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },

  donutCard: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  legend: { flex: 1, gap: space.sm + 1 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: 3 },
  legendName: { ...typography.label, fontWeight: '400', color: colors.ink, flex: 1 },

  block: { gap: space.lg },
  blockHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  blockTitle: { ...typography.bodyStrong, color: colors.ink },
  delta: { ...typography.caption, color: colors.inkMuted },
  deltaDown: { ...typography.mono, color: colors.income },
  deltaUp: { ...typography.mono, color: colors.warn },
  hint: { ...typography.label, fontWeight: '400', color: colors.inkMuted },

  budgetRow: { gap: space.sm - 2 },
  budgetLine: { flexDirection: 'row', justifyContent: 'space-between' },
  budgetName: { ...typography.label, fontWeight: '400', color: colors.inkSoft },
  budgetValue: { ...typography.amountSm, color: colors.inkSoft },
  budgetValueWarn: { color: colors.warn },
})
