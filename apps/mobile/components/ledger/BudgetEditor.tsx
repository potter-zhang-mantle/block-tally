import { Button, ButtonRow, Chip, Field } from '@/components/ui'
import { EVENTS, track } from '@/lib/analytics'
import { useRepository } from '@/lib/repository-context'
import { colors, elevation, radius, space, typography } from '@/lib/theme'
import { bucketAmount, formatMinor, parseDecimalToMinor } from '@blocktally/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

export interface BudgetEditorTarget {
  budgetId?: string
  categoryId: string | null
  amountMinor: number
}

export interface BudgetEditorCategory {
  id: string
  name: string
}

export interface BudgetEditorProps {
  target: BudgetEditorTarget
  categories: readonly BudgetEditorCategory[]
  currencySymbol: string
  onClose: () => void
}

/**
 * Bottom sheet for creating and editing budgets (§04 弹层 radius 22).
 * Validation lives in `parseDecimalToMinor`, so a bad amount fails here rather
 * than reaching the repository.
 */
export function BudgetEditor({
  target,
  categories,
  currencySymbol,
  onClose,
}: BudgetEditorProps) {
  const repo = useRepository()
  const queryClient = useQueryClient()

  const [amount, setAmount] = useState(
    target.amountMinor > 0 ? formatMinor(target.amountMinor) : '',
  )
  const [categoryId, setCategoryId] = useState(target.categoryId)
  const [error, setError] = useState<string | null>(null)

  const isOverall = target.categoryId === null

  const saveMutation = useMutation({
    mutationFn: async () => {
      const amountMinor = parseDecimalToMinor(amount)
      return repo.upsertBudget({ id: target.budgetId, categoryId, amountMinor })
    },
    onSuccess: async (saved) => {
      track(EVENTS.budgetSet, {
        scope: isOverall ? 'overall' : 'category',
        amount_bucket: bucketAmount(saved.amountMinor),
        is_new: !target.budgetId,
      })
      await queryClient.invalidateQueries({ queryKey: ['budgets'] })
      onClose()
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : '金额格式不对')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!target.budgetId) return
      await repo.deleteBudget(target.budgetId)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['budgets'] })
      onClose()
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : '删除失败')
    },
  })

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} accessibilityLabel="关闭" onPress={onClose} />
      <KeyboardAvoidingView
        // The sheet sits at the bottom; without this the software keyboard
        // covers the 保存 button entirely and the sheet becomes unusable.
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <Text style={styles.title}>{isOverall ? '本期总预算' : '分类预算'}</Text>

        {!isOverall && categories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {categories.map((category) => (
              <Chip
                key={category.id}
                label={category.name}
                selected={category.id === categoryId}
                onPress={() => setCategoryId(category.id)}
              />
            ))}
          </ScrollView>
        ) : null}

        <Field
          label={`月度上限（${currencySymbol}）`}
          value={amount}
          onChangeText={(next) => {
            setError(null)
            setAmount(next)
          }}
          placeholder="0.00"
          keyboardType="decimal-pad"
          numeric
          error={error ?? undefined}
        />

        <Button
          label={saveMutation.isPending ? '保存中…' : '保存'}
          onPress={() => saveMutation.mutate()}
          disabled={saveMutation.isPending || amount.trim() === ''}
        />

        <ButtonRow>
          {target.budgetId ? (
            <Button
              label="删除预算"
              variant="danger"
              size="md"
              block={false}
              style={styles.rowButton}
              onPress={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            />
          ) : null}
          <Button
            label="取消"
            variant="outline"
            size="md"
            block={false}
            style={styles.rowButton}
            onPress={onClose}
          />
        </ButtonRow>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const GRABBER_WIDTH = 40

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.card,
    paddingBottom: space.xxxl + space.md,
    gap: space.lg,
    ...elevation.overlay,
  },
  grabber: {
    width: GRABBER_WIDTH,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    alignSelf: 'center',
  },
  title: { ...typography.titleSm, color: colors.ink },
  chips: { gap: space.sm },
  rowButton: { flex: 1 },
})
