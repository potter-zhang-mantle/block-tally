import {
  Amount,
  CategoryPicker,
  CategoryPickerEmpty,
  Keypad,
  Segmented,
  UndoToast,
} from '@/components/ui'
import { notify } from '@/lib/alert'
import { buildTxnParams, EVENTS, track } from '@/lib/analytics'
import { currencySymbol } from '@/lib/currency'
import { dayLabel } from '@/lib/format'
import { TXN_QUERY_KEY, useAccounts, useCategories, useSettings } from '@/lib/queries'
import { useRepository } from '@/lib/repository-context'
import { colors, space, typography } from '@/lib/theme'
import {
  amountInputTotalMinor,
  EMPTY_AMOUNT_INPUT,
  formatMinorGrouped,
  pressAmountKey,
  type AmountInputState,
  type AmountKey,
} from '@blocktally/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

type Kind = 'expense' | 'income'

const KIND_OPTIONS = [
  { value: 'expense' as const, label: '支出' },
  { value: 'income' as const, label: '收入' },
]

/** The date key cycles through the days people actually back-date to. */
const DAY_OFFSETS = [0, -1, -2] as const
const MS_PER_DAY = 86_400_000
const NOTE_MAX_LENGTH = 80

/**
 * §06 screen 03 — 记账 方案 A（金额优先）.
 * Opens straight onto the keypad with the first category preselected, so the
 * fastest path is 输金额 → 保存: two taps. Changing category costs one more.
 */
export default function AddTxnScreen() {
  const repo = useRepository()
  const router = useRouter()
  const queryClient = useQueryClient()

  const [kind, setKind] = useState<Kind>('expense')
  const [input, setInput] = useState<AmountInputState>(EMPTY_AMOUNT_INPUT)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [dayOffsetIndex, setDayOffsetIndex] = useState(0)
  const [note, setNote] = useState('')
  const [savedMinor, setSavedMinor] = useState<number | null>(null)

  const settingsQuery = useSettings()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories(kind)

  const categories = categoriesQuery.data ?? []
  const selectedCategoryId = categoryId ?? categories[0]?.id ?? null
  const account = accountsQuery.data?.[0]
  const symbol = currencySymbol(settingsQuery.data?.baseCurrency)

  const totalMinor = amountInputTotalMinor(input)
  const occurredAt = Date.now() + DAY_OFFSETS[dayOffsetIndex]! * MS_PER_DAY

  // 记账时长 is measured from modal mount, not app launch: TRD-01 §1 defines
  // the metric as 记账页曝光 → 保存成功, and folding in cold-start time would
  // make the median unreadable. Reset after each save so a second txn in the
  // same session is timed from when the keypad cleared.
  const openedAtRef = useRef(Date.now())

  useEffect(() => {
    openedAtRef.current = Date.now()
    // The FAB is currently the only route here; the field exists so the AI 输入条
    // (Phase 0.5) and cold-start deep links stay separable in the median.
    track(EVENTS.addOpen, { entry: 'fab' })
  }, [])

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!account) throw new Error('没有可用账户，先在「我的 · 账户」里建一个')
      if (!selectedCategoryId) throw new Error('先选一个分类')
      if (totalMinor <= 0) throw new Error('金额要大于 0')

      return repo.createTxn({
        kind,
        accountId: account.id,
        categoryId: selectedCategoryId,
        amountMinor: totalMinor,
        occurredAt,
        note: note.trim() || undefined,
      })
    },
    onSuccess: async (created) => {
      const selected = categories.find((row) => row.id === created.categoryId)
      track(
        EVENTS.txnSaved,
        buildTxnParams({
          amountMinor: created.amountMinor,
          kind: created.kind,
          source: created.source,
          category: selected ? { slug: selected.slug, isSystem: selected.isSystem } : null,
          hasNote: Boolean(created.note),
          durationMs: Date.now() - openedAtRef.current,
        }),
      )
      openedAtRef.current = Date.now()

      await invalidateLedger()
      setSavedMinor(created.amountMinor)
      setInput(EMPTY_AMOUNT_INPUT)
      setNote('')
    },
    onError: (error: unknown) => {
      notify('记不进去', error instanceof Error ? error.message : '请检查输入')
    },
  })

  const undoMutation = useMutation({
    mutationFn: async () => {
      const [latest] = await repo.listRecentTxns(1)
      if (!latest) throw new Error('没有可撤销的账目')
      await repo.softDeleteTxn(latest.id)
    },
    onSuccess: async () => {
      track(EVENTS.txnUndo)
      await invalidateLedger()
      setSavedMinor(null)
    },
    onError: (error: unknown) => {
      notify('撤销失败', error instanceof Error ? error.message : '请稍后再试')
    },
  })

  async function invalidateLedger(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: TXN_QUERY_KEY })
    await queryClient.invalidateQueries({ queryKey: ['accounts'] })
  }

  function handleKey(key: AmountKey) {
    setSavedMinor(null)
    setInput((previous) => pressAmountKey(previous, key))
  }

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="取消"
          hitSlop={space.md}
          onPress={() => router.back()}
        >
          <Text style={styles.headerAction}>取消</Text>
        </Pressable>

        <Segmented
          options={KIND_OPTIONS}
          value={kind}
          onChange={(next) => {
            setKind(next)
            setCategoryId(null)
          }}
          compact
          accessibilityLabel="收支类型"
        />

        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.amountBlock}>
        <Amount minor={totalMinor} tone="neutral" size="display" symbol={symbol} />
        <Text style={styles.amountMeta}>
          {account?.name ?? '未设置账户'} · {dayLabel(occurredAt)}
          {input.pendingMinor !== null
            ? ` · 已累加 ${symbol}${formatMinorGrouped(input.pendingMinor)}`
            : ''}
        </Text>
      </View>

      {categories.length === 0 ? (
        <CategoryPickerEmpty message="还没有可用分类" />
      ) : (
        <CategoryPicker
          categories={categories}
          selectedId={selectedCategoryId}
          onSelect={setCategoryId}
        />
      )}

      <View style={styles.padBlock}>
        <View style={styles.noteBlock}>
          <TextInput
            accessibilityLabel="备注"
            value={note}
            onChangeText={setNote}
            placeholder="加个备注（可选）"
            placeholderTextColor={colors.inkMuted}
            style={styles.note}
            maxLength={NOTE_MAX_LENGTH}
          />
        </View>

        {savedMinor !== null ? (
          <View style={styles.toastBlock}>
            <UndoToast
              message={`已记一笔 ${symbol}${formatMinorGrouped(savedMinor)}`}
              actionLabel="撤销"
              onAction={() => undoMutation.mutate()}
            />
          </View>
        ) : null}

        <Keypad
          onKey={handleKey}
          onSave={() => createMutation.mutate()}
          saveDisabled={createMutation.isPending || totalMinor <= 0}
          dateLabel={dayLabel(occurredAt)}
          onDatePress={() => setDayOffsetIndex((index) => (index + 1) % DAY_OFFSETS.length)}
        />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.screen,
    paddingTop: space.sm - 2,
    paddingBottom: space.sm + 2,
  },
  headerAction: { ...typography.body, color: colors.inkSoft },
  headerSpacer: { width: 32 },
  amountBlock: {
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.md,
    alignItems: 'flex-end',
    gap: space.xs + 2,
  },
  amountMeta: { ...typography.label, fontWeight: '400', color: colors.inkMuted },
  noteBlock: { paddingHorizontal: space.screen, paddingBottom: space.sm + 2 },
  note: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.md + 1,
    fontSize: 14,
    color: colors.ink,
  },
  toastBlock: { paddingHorizontal: space.screen, paddingBottom: space.sm + 2 },
  padBlock: { marginTop: 'auto' },
})
