import { CategoryEditor, type CategoryEditorTarget } from '@/components/ledger/CategoryEditor'
import { Button, Card, CategoryMark, ListGroup, ListRow, Segmented } from '@/components/ui'
import { notify } from '@/lib/alert'
import { useCategoriesIncludingHidden } from '@/lib/queries'
import { colors, space, typography } from '@/lib/theme'
import { Stack } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

type Kind = 'expense' | 'income'

const KIND_OPTIONS = [
  { value: 'expense' as const, label: '支出' },
  { value: 'income' as const, label: '收入' },
]

/**
 * 分类管理.
 *
 * Presets and user categories are listed together but treated differently:
 * a preset can be renamed and hidden, never deleted — its `slug` is the
 * AI/rules vocabulary (TRD-01 §7), and the UI offers no way to bring one back.
 */
export default function CategoriesScreen() {
  const [kind, setKind] = useState<Kind>('expense')
  const [target, setTarget] = useState<CategoryEditorTarget | null>(null)

  const query = useCategoriesIncludingHidden()
  const all = query.data ?? []
  const rows = all.filter((row) => row.kind === kind)
  const visible = rows.filter((row) => row.hiddenAt === null)
  const hidden = rows.filter((row) => row.hiddenAt !== null)

  return (
    <>
      <Stack.Screen options={{ title: '分类管理' }} />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <Segmented
          options={KIND_OPTIONS}
          value={kind}
          onChange={setKind}
          accessibilityLabel="收支类型"
        />

        <Button
          label="新建分类"
          testID="category-add"
          onPress={() => setTarget({ mode: 'create', kind })}
        />

        <ListGroup title={`使用中 · ${visible.length}`}>
          {visible.map((row) => (
            <ListRow
              key={row.id}
              testID={`category-row-${row.name}`}
              label={row.name}
              value={row.isSystem === 1 ? '预设' : '自定义'}
              onPress={() =>
                setTarget({
                  mode: 'edit',
                  id: row.id,
                  name: row.name,
                  kind: row.kind as Kind,
                  isSystem: row.isSystem === 1,
                  isHidden: false,
                })
              }
            />
          ))}
        </ListGroup>

        {hidden.length > 0 ? (
          <>
            <ListGroup title={`已隐藏 · ${hidden.length}`}>
              {hidden.map((row) => (
                <ListRow
                  key={row.id}
                  testID={`category-row-${row.name}`}
                  label={row.name}
                  value="已隐藏"
                  onPress={() =>
                    setTarget({
                      mode: 'edit',
                      id: row.id,
                      name: row.name,
                      kind: row.kind as Kind,
                      isSystem: row.isSystem === 1,
                      isHidden: true,
                    })
                  }
                />
              ))}
            </ListGroup>
            <Text style={styles.note}>
              隐藏的分类不出现在记账页，但已经记过的账目仍然显示它的名字。
            </Text>
          </>
        ) : null}

        {visible.length === 0 ? (
          <Card>
            <Text style={styles.empty}>
              这一类下没有可用分类了。新建一个，或者从「已隐藏」里恢复。
            </Text>
          </Card>
        ) : null}

        <PreviewRow names={visible.slice(0, PREVIEW_COUNT).map((row) => row.name)} />
      </ScrollView>

      {target ? (
        <CategoryEditor
          target={target}
          onClose={() => setTarget(null)}
          onError={(message) => notify('改不了', message)}
        />
      ) : null}
    </>
  )
}

/** The picker shows a one-character mark; show it here so renames are informed. */
const PREVIEW_COUNT = 8

function PreviewRow({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null
  return (
    <View style={styles.preview}>
      <Text style={styles.previewLabel}>记账页宫格预览</Text>
      <View style={styles.previewMarks}>
        {names.map((name) => (
          <View key={name} style={styles.previewItem}>
            <CategoryMark name={name} size="sm" />
            <Text style={styles.previewName} numberOfLines={1}>
              {name}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: {
    padding: space.screen,
    paddingBottom: space.xxxl,
    gap: space.md,
  },
  note: {
    ...typography.caption,
    color: colors.inkMuted,
    lineHeight: 18,
    paddingHorizontal: space.xs,
    marginTop: -space.xs,
  },
  empty: { ...typography.body, color: colors.inkSoft, lineHeight: 21 },
  preview: { gap: space.sm, paddingTop: space.sm },
  previewLabel: {
    ...typography.label,
    fontWeight: '400',
    color: colors.inkMuted,
    paddingLeft: space.xs,
  },
  previewMarks: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  previewItem: { alignItems: 'center', gap: 4, width: 44 },
  previewName: { ...typography.caption, color: colors.inkSoft, fontSize: 10 },
})
