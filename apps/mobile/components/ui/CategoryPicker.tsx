import { colors, space, typography } from '@/lib/theme'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { CategoryMark } from './CategoryMark'

export interface PickableCategory {
  id: string
  name: string
}

export interface CategoryPickerProps {
  categories: readonly PickableCategory[]
  selectedId: string | null
  onSelect: (id: string) => void
}

const TILE_WIDTH = 60

/**
 * §06 screen 03 — the horizontal category strip that sits above the keypad.
 * Scheme A keeps the keyboard primary, so categories never push it off-screen.
 */
export function CategoryPicker({ categories, selectedId, onSelect }: CategoryPickerProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
    >
      {categories.map((category) => {
        const selected = category.id === selectedId
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            testID={`picker-category-${category.name}`}
            accessibilityLabel={`分类 ${category.name}`}
            onPress={() => onSelect(category.id)}
            style={styles.tile}
          >
            <CategoryMark name={category.name} size="lg" tone="outline" selected={selected} />
            <Text
              style={[styles.label, selected ? styles.labelSelected : styles.labelIdle]}
              numberOfLines={1}
            >
              {category.name}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

export function CategoryPickerEmpty({ message }: { message: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  strip: { gap: space.sm + 2, paddingHorizontal: space.screen, paddingVertical: space.sm },
  tile: { width: TILE_WIDTH, alignItems: 'center', gap: space.xs + 2 },
  label: { fontSize: 11 },
  labelSelected: { color: colors.accent, fontWeight: '700' },
  labelIdle: { color: colors.inkMuted },
  empty: { paddingHorizontal: space.screen, paddingVertical: space.md },
  emptyText: { ...typography.caption, color: colors.inkMuted },
})
