import { useRepository } from '@/lib/repository-context'
import { colors } from '@/lib/theme'
import { formatMinor, monthlySummary, periodWindow, type LedgerTxn } from '@blocktally/core'
import { useQuery } from '@tanstack/react-query'
import { Link, useRouter } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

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

export default function HomeScreen() {
  const repo = useRepository()
  const router = useRouter()
  const window = periodWindow(1, new Date())

  const monthTxnsQuery = useQuery({
    queryKey: ['txns', 'month', window.startMs, window.endMs],
    queryFn: () => repo.listTxnsInRange(window.startMs, window.endMs),
  })

  const recentQuery = useQuery({
    queryKey: ['txns', 'recent'],
    queryFn: () => repo.listRecentTxns(30),
  })

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => repo.listCategories(),
  })

  const summary = monthlySummary(
    (monthTxnsQuery.data ?? []).map(toLedgerTxn),
    { monthDate: new Date() },
  )
  const categoryName = new Map(
    (categoriesQuery.data ?? []).map((c) => [c.id, `${c.icon ?? ''} ${c.name}`]),
  )

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>本月结余</Text>
          <Text style={styles.summaryNet}>¥{formatMinor(summary.net)}</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.income}>收入 ¥{formatMinor(summary.income)}</Text>
            <Text style={styles.expense}>支出 ¥{formatMinor(summary.expense)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>最近记账</Text>
        {(recentQuery.data ?? []).length === 0 ? (
          <Text style={styles.empty}>还没有账目。点右下角，3 秒记一笔。</Text>
        ) : (
          (recentQuery.data ?? []).map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`查看账目 ${categoryName.get(row.categoryId ?? '') ?? '未分类'}`}
              style={styles.txnRow}
              onPress={() => router.push(`/txn/${row.id}`)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.txnTitle}>
                  {categoryName.get(row.categoryId ?? '') ?? '未分类'}
                </Text>
                <Text style={styles.txnMeta}>
                  {new Date(row.occurredAt).toLocaleString()}
                </Text>
              </View>
              <Text
                style={[
                  styles.txnAmount,
                  { color: row.kind === 'income' ? colors.income : colors.ink },
                ]}
              >
                {row.kind === 'income' ? '+' : '-'}¥{formatMinor(row.amountMinor)}
              </Text>
            </Pressable>
          ))
        )}
      </ScrollView>

      <Link href="/add" asChild>
        <Pressable style={styles.fab} accessibilityRole="button" accessibilityLabel="记一笔">
          <Text style={styles.fabText}>+</Text>
        </Pressable>
      </Link>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 100 },
  summaryCard: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  summaryLabel: { color: '#C9DED3', fontSize: 13 },
  summaryNet: { color: '#fff', fontSize: 32, fontWeight: '700', marginTop: 4 },
  summaryRow: { flexDirection: 'row', gap: 16, marginTop: 12 },
  income: { color: '#B8F0D2', fontSize: 13 },
  expense: { color: '#F6C7C0', fontSize: 13 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 10 },
  empty: { color: colors.muted, lineHeight: 22 },
  txnRow: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  txnTitle: { color: colors.ink, fontWeight: '600', fontSize: 15 },
  txnMeta: { color: colors.muted, fontSize: 12, marginTop: 4 },
  txnAmount: { fontSize: 16, fontWeight: '700' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabText: { color: '#fff', fontSize: 32, lineHeight: 34, fontWeight: '500' },
})
