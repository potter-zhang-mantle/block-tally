import { Amount, Card, CategoryMark, EmptyState } from '@/components/ui'
import { currencySymbol } from '@/lib/currency'
import { useAccountBalances, useAccounts, useSettings } from '@/lib/queries'
import { colors, radius, space, typography } from '@/lib/theme'
import { Stack } from 'expo-router'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

/**
 * `account.type` values that represent debt. Their balance is shown in danger
 * red and they are grouped apart from funds (§06 screen 10).
 */
const CREDIT_TYPES = new Set(['credit', 'loan'])

/** Human labels for the enum, so the row never shows a raw slug alone. */
const TYPE_LABELS: Record<string, string> = {
  cash: '现金',
  bank: '银行卡',
  wechat: '微信',
  alipay: '支付宝',
  credit: '信用卡',
  loan: '借贷',
  crypto_wallet: '链上钱包',
}

/** §06 screen 10 — 账户管理. Net worth is aggregated, never stored. */
export default function AccountsScreen() {
  const settingsQuery = useSettings()
  const accountsQuery = useAccounts()
  const balancesQuery = useAccountBalances()

  const symbol = currencySymbol(settingsQuery.data?.baseCurrency)
  const balances = new Map(
    (balancesQuery.data ?? []).map((row) => [row.accountId, row.balanceMinor]),
  )

  const accounts = accountsQuery.data ?? []
  const funds = accounts.filter((account) => !CREDIT_TYPES.has(account.type))
  const credit = accounts.filter((account) => CREDIT_TYPES.has(account.type))
  const netWorthMinor = accounts.reduce(
    (total, account) => total + (balances.get(account.id) ?? 0),
    0,
  )

  return (
    <>
      <Stack.Screen options={{ title: '账户' }} />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <Card>
          <Text style={styles.netLabel}>净资产 · 由交易聚合，不单独存储</Text>
          <Amount
            minor={netWorthMinor}
            tone="neutral"
            size="lg"
            symbol={symbol}
            style={styles.netValue}
          />
        </Card>

        {accounts.length === 0 ? (
          <EmptyState title="还没有账户" hint="记第一笔账时会自动用上默认的现金账户。" />
        ) : null}

        <AccountGroup
          title="资金账户"
          accounts={funds}
          balances={balances}
          symbol={symbol}
        />
        <AccountGroup
          title="信用账户"
          accounts={credit}
          balances={balances}
          symbol={symbol}
          isCredit
        />
      </ScrollView>
    </>
  )
}

interface AccountRow {
  id: string
  name: string
  type: string
  currency: string
}

function AccountGroup({
  title,
  accounts,
  balances,
  symbol,
  isCredit = false,
}: {
  title: string
  accounts: ReadonlyArray<AccountRow>
  balances: ReadonlyMap<string, number>
  symbol: string
  isCredit?: boolean
}) {
  if (accounts.length === 0) return null

  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      {accounts.map((account) => {
        const balanceMinor = balances.get(account.id) ?? 0
        return (
          <View key={account.id} style={styles.row}>
            <CategoryMark name={account.name} size="md" tone={isCredit ? 'outline' : 'default'} />
            <View style={styles.rowBody}>
              <Text style={styles.rowName} numberOfLines={1}>
                {account.name}
              </Text>
              <Text style={styles.rowMeta}>
                {TYPE_LABELS[account.type] ?? account.type} · {account.currency}
              </Text>
            </View>
            <Amount
              minor={balanceMinor}
              tone={balanceMinor < 0 ? 'expense' : 'neutral'}
              size="md"
              style={balanceMinor < 0 ? styles.negative : undefined}
            />
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.screen, gap: space.lg, paddingBottom: space.xxxl },
  netLabel: { ...typography.label, fontWeight: '400', color: colors.inkMuted },
  netValue: { marginTop: space.xs + 2 },

  group: { gap: space.sm },
  groupTitle: { ...typography.label, fontWeight: '400', color: colors.inkMuted, paddingLeft: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.row + 2,
    padding: space.md + 2,
  },
  rowBody: { flex: 1, gap: 3 },
  rowName: { ...typography.bodyStrong, color: colors.ink },
  rowMeta: { ...typography.caption, color: colors.inkMuted },
  negative: { color: colors.danger },
})
