import { useRepository } from '@/lib/repository-context'
import { colors } from '@/lib/theme'
import { formatMinor } from '@blocktally/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'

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

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => repo.listCategories(),
  })

  const deleteMutation = useMutation({
    mutationFn: () => repo.softDeleteTxn(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['txns'] })
      router.back()
    },
  })

  const row = txnQuery.data
  if (!row) {
    return (
      <View style={styles.root}>
        <Text style={styles.meta}>加载中或不存在</Text>
      </View>
    )
  }

  const category = (categoriesQuery.data ?? []).find((c) => c.id === row.categoryId)

  return (
    <View style={styles.root}>
      <Text style={styles.amount}>
        {row.kind === 'income' ? '+' : '-'}¥{formatMinor(row.amountMinor)}
      </Text>
      <Text style={styles.line}>{category ? `${category.icon} ${category.name}` : '未分类'}</Text>
      <Text style={styles.meta}>{new Date(row.occurredAt).toLocaleString()}</Text>
      <Text style={styles.meta}>来源：{row.source}</Text>
      {row.note ? <Text style={styles.meta}>备注：{row.note}</Text> : null}

      <Pressable
        style={styles.delete}
        onPress={() =>
          Alert.alert('删除这笔账？', '可在同步上线前视为软删除。', [
            { text: '取消', style: 'cancel' },
            { text: '删除', style: 'destructive', onPress: () => deleteMutation.mutate() },
          ])
        }
      >
        <Text style={styles.deleteText}>删除</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20 },
  amount: { fontSize: 36, fontWeight: '800', color: colors.ink, marginBottom: 16 },
  line: { fontSize: 18, color: colors.ink, fontWeight: '600', marginBottom: 8 },
  meta: { color: colors.muted, marginBottom: 6 },
  delete: {
    marginTop: 32,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.danger,
    paddingVertical: 14,
    alignItems: 'center',
  },
  deleteText: { color: colors.danger, fontWeight: '700' },
})
