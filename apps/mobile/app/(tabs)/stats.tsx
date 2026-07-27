import { useRepository } from '@/lib/repository-context'
import { colors } from '@/lib/theme'
import {
  categoryBreakdown,
  formatMinor,
  monthlySummary,
  periodWindow,
  type LedgerTxn,
} from '@blocktally/core'
import { useQuery } from '@tanstack/react-query'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

function toLedgerTxn(row: {
  id: string
  kind: string
  accountId: string
  categoryId: string | null
  amountMinor: number
  currency: string
  baseAmountMinor: number
  baseCurrency: string
  occurredAt: number
  status: string
  deletedAt: number | null
}): LedgerTxn {
  return {
    id: row.id,
    kind: row.kind as LedgerTxn['kind'],
    accountId: row.accountId,
    categoryId: row.categoryId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    baseAmountMinor: row.baseAmountMinor,
    baseCurrency: row.baseCurrency,
    occurredAt: row.occurredAt,
    status: row.status as LedgerTxn['status'],
    deletedAt: row.deletedAt,
  }
}

export default function StatsScreen() {
  const repo = useRepository()
  const window = periodWindow(1, new Date())

  const txnsQuery = useQuery({
    queryKey: ['txns', 'month', window.startMs, window.endMs],
    queryFn: () => repo.listTxnsInRange(window.startMs, window.endMs),
  })
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => repo.listCategories(),
  })

  const ledgerTxns = (txnsQuery.data ?? []).map(toLedgerTxn)
  const summary = monthlySummary(ledgerTxns, { monthDate: new Date() })
  const breakdown = categoryBreakdown(ledgerTxns, {
    monthDate: new Date(),
    kind: 'expense',
  })
  const names = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]))

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.label}>本月支出</Text>
        <Text style={styles.value}>¥{formatMinor(summary.expense)}</Text>
        <Text style={styles.sub}>收入 ¥{formatMinor(summary.income)}</Text>
      </View>

      <Text style={styles.section}>分类占比</Text>
      {breakdown.length === 0 ? (
        <Text style={styles.empty}>本月还没有支出记录。</Text>
      ) : (
        breakdown.map((row) => (
          <View key={row.categoryId} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{names.get(row.categoryId) ?? row.categoryId}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.round(row.ratio * 100)}%` }]} />
              </View>
            </View>
            <Text style={styles.rowAmount}>¥{formatMinor(row.total)}</Text>
          </View>
        ))
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  label: { color: colors.muted, fontSize: 13 },
  value: { color: colors.ink, fontSize: 28, fontWeight: '700', marginTop: 4 },
  sub: { color: colors.muted, marginTop: 8 },
  section: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 10 },
  empty: { color: colors.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowTitle: { color: colors.ink, fontWeight: '600', marginBottom: 8 },
  barTrack: { height: 8, backgroundColor: colors.accentSoft, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: colors.accent },
  rowAmount: { fontWeight: '700', color: colors.ink },
})
