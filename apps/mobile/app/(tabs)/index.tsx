import { BalanceCard } from '@/components/ledger/BalanceCard'
import { TxnList, type DisplayTxn } from '@/components/ledger/TxnList'
import { SectionHeader, StatusPill } from '@/components/ui'
import { monthLabel } from '@/lib/format'
import {
  useAccounts,
  useBudgets,
  useCategories,
  useLedgerPeriod,
  usePeriodTxns,
  useSettings,
} from '@/lib/queries'
import { currencySymbol } from '@/lib/currency'
import { colors, space, typography } from '@/lib/theme'
import { toLedgerTxns } from '@/lib/txn'
import { budgetProgress, monthlySummary } from '@blocktally/core'
import { useRouter } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

/** §06 screen 02 — 首页 / 账本. */
export default function LedgerScreen() {
  const router = useRouter()
  const { startDay, window } = useLedgerPeriod()

  const settingsQuery = useSettings()
  const txnsQuery = usePeriodTxns(window)
  const categoriesQuery = useCategories()
  const accountsQuery = useAccounts()
  const budgetsQuery = useBudgets()

  const rows = (txnsQuery.data ?? []) as DisplayTxn[]
  const ledgerTxns = toLedgerTxns(rows)
  const summary = monthlySummary(ledgerTxns, { monthDate: new Date(), startDay })

  // Read the overall budget through budgetProgress so it honours the budget's
  // own startDay rather than assuming it matches settings.startDay.
  const overallProgress = budgetProgress(
    ledgerTxns,
    (budgetsQuery.data ?? []).filter((budget) => budget.categoryId === null),
    { monthDate: new Date() },
  )[0]
  const symbol = currencySymbol(settingsQuery.data?.baseCurrency)

  const categoryNames = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]))
  const accountNames = new Map((accountsQuery.data ?? []).map((a) => [a.id, a.name]))

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.month}>{monthLabel(window.startMs)}</Text>
          <StatusPill label="本地 · 未同步" />
        </View>

        <BalanceCard
          netMinor={summary.net}
          incomeMinor={summary.income}
          expenseMinor={summary.expense}
          budget={
            overallProgress
              ? { limitMinor: overallProgress.limit, spentMinor: overallProgress.spent }
              : null
          }
          currencySymbol={symbol}
        />

        <SectionHeader title="最近记账" />

        <TxnList
          rows={rows}
          categoryNames={categoryNames}
          accountNames={accountNames}
          onSelect={(id) => router.push(`/txn/${id}`)}
        />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: space.screen, paddingBottom: space.xxxl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    paddingTop: space.sm - 2,
    paddingBottom: space.md + 2,
  },
  month: { ...typography.titleMd, color: colors.ink },
})
