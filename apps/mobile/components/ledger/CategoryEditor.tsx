import { Button, ButtonRow, Field } from '@/components/ui'
import { useCategoryCount } from '@/lib/queries'
import { useRepository } from '@/lib/repository-context'
import { colors, elevation, radius, space, typography } from '@/lib/theme'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native'

export type CategoryEditorTarget =
  | { mode: 'create'; kind: 'expense' | 'income' }
  | {
      mode: 'edit'
      id: string
      name: string
      kind: 'expense' | 'income'
      isSystem: boolean
      isHidden: boolean
    }

export interface CategoryEditorProps {
  target: CategoryEditorTarget
  onClose: () => void
  onError: (message: string) => void
}

const NAME_MAX_LENGTH = 12

/**
 * Bottom sheet for creating, renaming, hiding and deleting a category.
 *
 * The destructive actions are deliberately asymmetric:
 *  - presets can be hidden but never deleted (their `slug` is the AI/rules
 *    vocabulary, and nothing in the UI could re-create one);
 *  - a category still referenced by transactions can only be hidden, because
 *    deleting it would leave those rows pointing at nothing.
 * Both rules are enforced in the repository too — this UI only avoids offering
 * a button that is guaranteed to fail.
 */
export function CategoryEditor({ target, onClose, onError }: CategoryEditorProps) {
  const repo = useRepository()
  const queryClient = useQueryClient()

  const [name, setName] = useState(target.mode === 'edit' ? target.name : '')
  const [error, setError] = useState<string | null>(null)

  const isEdit = target.mode === 'edit'
  const usageQuery = useCategoryCount(isEdit ? target.id : null)
  const usedCount = usageQuery.data ?? 0
  const canDelete = isEdit && !target.isSystem && usedCount === 0

  async function invalidate(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: ['categories'] })
  }

  function fail(err: unknown, fallback: string): void {
    setError(err instanceof Error ? err.message : fallback)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (target.mode === 'create') return repo.createCategory({ name, kind: target.kind })
      return repo.renameCategory(target.id, name)
    },
    onSuccess: async () => {
      await invalidate()
      onClose()
    },
    onError: (err: unknown) => fail(err, '名称不合法'),
  })

  const hideMutation = useMutation({
    mutationFn: async () => {
      if (!isEdit) return
      await repo.setCategoryHidden(target.id, !target.isHidden)
    },
    onSuccess: async () => {
      await invalidate()
      onClose()
    },
    onError: (err: unknown) => fail(err, '操作失败'),
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!isEdit) return
      await repo.deleteCategory(target.id)
    },
    onSuccess: async () => {
      await invalidate()
      onClose()
    },
    // Repository-level rejections (usage / preset) surface here as a message
    // rather than a silent no-op.
    onError: (err: unknown) => {
      onError(err instanceof Error ? err.message : '删除失败')
      onClose()
    },
  })

  const busy = saveMutation.isPending || hideMutation.isPending || deleteMutation.isPending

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
        <Text style={styles.title}>
          {target.mode === 'create'
            ? `新建${target.kind === 'expense' ? '支出' : '收入'}分类`
            : '编辑分类'}
        </Text>

        <Field
          label="名称"
          testID="category-name"
          value={name}
          onChangeText={(next) => {
            setError(null)
            setName(next)
          }}
          placeholder="例如：宠物"
          maxLength={NAME_MAX_LENGTH}
          error={error ?? undefined}
        />

        {isEdit && target.isSystem ? (
          <Text style={styles.hint}>
            预设分类可以改名和隐藏，但不能删除——它的标识被账单识别和 AI 分类使用。
          </Text>
        ) : null}

        {isEdit && !target.isSystem && usedCount > 0 ? (
          <Text style={styles.hint}>
            已有 {usedCount} 笔账目用着它，所以不能删除。隐藏它可以让它不再出现在记账页。
          </Text>
        ) : null}

        <Button
          label={saveMutation.isPending ? '保存中…' : '保存'}
          testID="category-save"
          onPress={() => saveMutation.mutate()}
          disabled={busy || name.trim() === ''}
        />

        {isEdit ? (
          <ButtonRow>
            <Button
              label={target.isHidden ? '取消隐藏' : '隐藏'}
              testID="category-hide"
              variant="outline"
              size="md"
              block={false}
              style={styles.rowButton}
              onPress={() => hideMutation.mutate()}
              disabled={busy}
            />
            {canDelete ? (
              <Button
                label="删除"
                testID="category-delete"
                variant="danger"
                size="md"
                block={false}
                style={styles.rowButton}
                onPress={() => deleteMutation.mutate()}
                disabled={busy}
              />
            ) : null}
          </ButtonRow>
        ) : null}

        <Button
          label="取消"
          variant="outline"
          size="md"
          onPress={onClose}
          disabled={busy}
        />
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
    gap: space.md,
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
  hint: { ...typography.caption, color: colors.inkMuted, lineHeight: 18 },
  rowButton: { flex: 1 },
})
