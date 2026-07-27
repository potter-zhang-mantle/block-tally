import { colors, radius } from '@/lib/theme'
import { categoryMark } from '@blocktally/core'
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'

export type CategoryMarkSize = 'sm' | 'md' | 'lg'

interface SizeSpec {
  box: number
  radius: number
  font: number
}

const SIZES: Record<CategoryMarkSize, SizeSpec> = {
  sm: { box: 34, radius: 10, font: 14 },
  md: { box: 38, radius: 11, font: 15 },
  lg: { box: 52, radius: radius.card, font: 18 },
}

export interface CategoryMarkProps {
  /** Category name; the glyph is derived, never stored. */
  name: string
  size?: CategoryMarkSize
  selected?: boolean
  /** `outline` is the unselected state inside a picker; `default` suits lists. */
  tone?: 'default' | 'outline' | 'warn'
  style?: StyleProp<ViewStyle>
}

/**
 * §05 分类宫格 — a one-character mark instead of an emoji. At 46px a Han glyph
 * is more legible than a colour icon and stays tied to `category.slug`.
 */
export function CategoryMark({
  name,
  size = 'md',
  selected = false,
  tone = 'default',
  style,
}: CategoryMarkProps) {
  const spec = SIZES[size]
  const surface = selected ? styles.selected : styles[tone]
  const ink = selected ? styles.inkSelected : inkStyles[tone]

  return (
    <View
      style={[
        styles.box,
        { width: spec.box, height: spec.box, borderRadius: spec.radius },
        surface,
        style,
      ]}
    >
      <Text style={[styles.glyph, ink, { fontSize: spec.font }]} allowFontScaling={false}>
        {categoryMark(name)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  default: { backgroundColor: colors.accentSoft, borderColor: 'transparent' },
  outline: { backgroundColor: colors.surface, borderColor: colors.border },
  warn: { backgroundColor: colors.warnSurface, borderColor: 'transparent' },
  selected: { backgroundColor: colors.accent, borderColor: colors.accent },
  glyph: { fontWeight: '700' },
  inkSelected: { color: colors.onAccent },
})

const inkStyles = StyleSheet.create({
  default: { color: colors.accent },
  outline: { color: colors.inkSoft },
  warn: { color: colors.warn },
})
