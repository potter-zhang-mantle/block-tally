import {
  Amount,
  Button,
  Card,
  CategoryMark,
  ListGroup,
  ListRow,
  StatusBadge,
  txnBadges,
} from '@/components/ui'
import { notify } from '@/lib/alert'
import { EVENTS, track } from '@/lib/analytics'
import { currencySymbol } from '@/lib/currency'
import { dayLabel, timeLabel } from '@/lib/format'
import { TXN_QUERY_KEY, useAccounts, useCategories, useSettings } from '@/lib/queries'
import { useRepository } from '@/lib/repository-context'
import { colors, space, typography } from '@/lib/theme'
import type { TxnSource, TxnStatus } from '@blocktally/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'

const SOURCE_LABELS: Record<string, string> = {
  manual: '手动记账',
  ai_text: 'AI 一句话',
  ai_voice: 'AI 语音',
  csv_import: '账单导入',
  chain: '链上同步',
}

export default function TxnDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const repo = useRepository()
  const router = useRouter()
  const queryClient = useQueryClient()

  const txnQuery = useQuery({
    queryKey: ['txn', id],
    queryFn: () => repo.getTxn(id),
    enabled: Boolean(id),
  })
  const categoriesQuery = useCategories()
  const accountsQuery = useAccounts()
  const settingsQuery = useSettings()

  const deleteMutation = useMutation({
    mutationFn: () => repo.softDeleteTxn(id),
    onSuccess: async () => {
      track(EVENTS.txnDeleted)
      await queryClient.invalidateQueries({ queryKey: TXN_QUERY_KEY })
      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
      router.back()
    },
    onError: (error: unknown) => {
      notify('删不掉', error instanceof Error ? error.message : '请稍后再试')
    },
  })

  const row = txnQuery.data
  const symbol = currencySymbol(settingsQuery.data?.baseCurrency)

  if (!row)
    return (
      <>
        <Stack.Screen options={{ title: '明细' }} />
        <View style={styles.root}>
          <Text style={styles.placeholder}>
            {txnQuery.isLoading ? '加载中…' : '这笔账目不存在，或者已经删掉了。'}
          </Text>
        </View>
      </>
    )

  const category = (categoriesQuery.data ?? []).find((c) => c.id === row.categoryId)
  const account = (accountsQuery.data ?? []).find((a) => a.id === row.accountId)
  const badges = txnBadges({
    status: row.status as TxnStatus,
    source: row.source as TxnSource,
  })
  const isIncome = row.kind === 'income'

  return (
    <>
      <Stack.Screen options={{ title: '明细' }} />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <Card hero>
          <View style={styles.head}>
            <CategoryMark name={category?.name ?? '未分类'} size="lg" />
            <View style={styles.headBody}>
              <Text style={styles.category}>{category?.name ?? '未分类'}</Text>
              <View style={styles.badges}>
                {badges.map((badge) => (
                  <StatusBadge key={badge.label} label={badge.label} tone={badge.tone} />
                ))}
              </View>
            </View>
          </View>
          <Amount
            minor={row.amountMinor}
            tone={isIncome ? 'income' : 'neutral'}
            size="display"
            signed
            symbol={symbol}
            style={styles.amount}
          />
        </Card>

        <ListGroup>
          <ListRow label="时间" value={`${dayLabel(row.occurredAt)} ${timeLabel(row.occurredAt)}`} />
          <ListRow label="账户" value={account?.name ?? '—'} />
          <ListRow label="来源" value={SOURCE_LABELS[row.source] ?? row.source} />
          {row.merchant ? <ListRow label="商户" value={row.merchant} /> : null}
          {row.note ? <ListRow label="备注" value={row.note} /> : null}
        </ListGroup>

        <Button
          label={deleteMutation.isPending ? '删除中…' : '删除这笔'}
          variant="danger"
          disabled={deleteMutation.isPending}
          onPress={() =>
            Alert.alert('删除这笔账？', '删除会写进 oplog，同步上线后其他设备也会跟着删。', [
              { text: '取消', style: 'cancel' },
              {
                text: '删除',
                style: 'destructive',
                onPress: () => deleteMutation.mutate(),
              },
            ])
          }
        />
      </ScrollView>
    </>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.screen, gap: space.lg, paddingBottom: space.xxxl },
  placeholder: { ...typography.body, color: colors.inkMuted, padding: space.screen },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headBody: { flex: 1, gap: space.sm - 2 },
  category: { ...typography.titleSm, color: colors.ink },
  badges: { flexDirection: 'row', gap: space.sm - 2 },
  amount: { marginTop: space.xl },
})
