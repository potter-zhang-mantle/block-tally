import { useRepository } from '@/lib/repository-context'
import { colors } from '@/lib/theme'
import { parseDecimalToMinor } from '@blocktally/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'] as const

export default function AddScreen() {
  const repo = useRepository()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState('0')
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [categoryId, setCategoryId] = useState<string | null>(null)

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: () => repo.listAccounts(),
  })
  const categoriesQuery = useQuery({
    queryKey: ['categories', kind],
    queryFn: () => repo.listCategories(kind),
  })

  const selectedCategoryId = categoryId ?? categoriesQuery.data?.[0]?.id ?? null

  const createMutation = useMutation({
    mutationFn: async () => {
      const accountId = accountsQuery.data?.[0]?.id
      if (!accountId) throw new Error('没有可用账户')
      if (!selectedCategoryId) throw new Error('请选择分类')
      const normalized = amount.endsWith('.') ? amount.slice(0, -1) : amount
      const amountMinor = parseDecimalToMinor(
        normalized === '0' || normalized === '' ? '0' : normalized,
      )
      return repo.createTxn({
        kind,
        accountId,
        categoryId: selectedCategoryId,
        amountMinor,
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['txns'] })
      router.back()
    },
    onError: (err) => {
      Alert.alert('记不进去', err instanceof Error ? err.message : '请检查金额')
    },
  })

  const displayAmount = useMemo(() => {
    if (!amount.includes('.')) return amount
    const [w, f = ''] = amount.split('.')
    return `${w}.${f.slice(0, 2)}`
  }, [amount])

  function onKey(key: string) {
    if (key === '⌫') {
      setAmount((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)))
      return
    }
    if (key === '.') {
      setAmount((prev) => (prev.includes('.') ? prev : `${prev}.`))
      return
    }
    setAmount((prev) => {
      if (prev === '0') return key
      if (prev.includes('.')) {
        const frac = prev.split('.')[1] ?? ''
        if (frac.length >= 2) return prev
      }
      if (prev.replace('.', '').length >= 9) return prev
      return `${prev}${key}`
    })
  }

  return (
    <View style={styles.root}>
      <View style={styles.kindRow}>
        {(['expense', 'income'] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => {
              setKind(k)
              setCategoryId(null)
            }}
            style={[styles.kindChip, kind === k && styles.kindChipActive]}
          >
            <Text style={[styles.kindText, kind === k && styles.kindTextActive]}>
              {k === 'expense' ? '支出' : '收入'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.amount}>¥{displayAmount}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
        {(categoriesQuery.data ?? []).map((cat) => {
          const active = cat.id === selectedCategoryId
          return (
            <Pressable
              key={cat.id}
              onPress={() => setCategoryId(cat.id)}
              style={[styles.cat, active && styles.catActive]}
            >
              <Text style={styles.catIcon}>{cat.icon}</Text>
              <Text style={[styles.catName, active && styles.catNameActive]}>{cat.name}</Text>
            </Pressable>
          )
        })}
      </ScrollView>

      <View style={styles.pad}>
        {KEYS.map((key) => (
          <Pressable key={key} style={styles.key} onPress={() => onKey(key)}>
            <Text style={styles.keyText}>{key}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        style={[styles.save, createMutation.isPending && { opacity: 0.6 }]}
        onPress={() => createMutation.mutate()}
        disabled={createMutation.isPending}
      >
        <Text style={styles.saveText}>保存</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  kindRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kindChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kindChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  kindText: { color: colors.muted, fontWeight: '600' },
  kindTextActive: { color: '#fff' },
  amount: {
    fontSize: 44,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
    marginVertical: 12,
  },
  cats: { gap: 8, paddingVertical: 8 },
  cat: {
    width: 76,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  catActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  catIcon: { fontSize: 20 },
  catName: { fontSize: 12, color: colors.muted, marginTop: 4 },
  catNameActive: { color: colors.accent, fontWeight: '700' },
  pad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  key: {
    width: '33.333%',
    paddingVertical: 16,
    alignItems: 'center',
  },
  keyText: { fontSize: 24, color: colors.ink, fontWeight: '500' },
  save: {
    marginTop: 8,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '700' },
})
