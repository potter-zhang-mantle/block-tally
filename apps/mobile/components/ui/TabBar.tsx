import { colors, elevation, radius, space } from '@/lib/theme'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Tab glyphs are built from flat geometry rather than an icon font — the
 * design system has no icon set, and four identical squares (as drawn in the
 * spec) give no wayfinding. Each shape stays inside the 22×22 box.
 */
export type TabGlyphShape = 'ledger' | 'reports' | 'budget' | 'profile'

export interface TabBarItem {
  key: string
  label: string
  glyph: TabGlyphShape
}

export interface TabBarProps {
  items: readonly TabBarItem[]
  activeKey: string
  onSelect: (key: string) => void
  onAdd: () => void
  addLabel?: string
}

const GLYPH_BOX = 22
const FAB_SIZE = 56
const FAB_LIFT = 24

/**
 * §05 导航 — four tabs with a raised centre entry key. The `+` is a peer of the
 * tabs, not a tab: it opens the add sheet rather than switching sections.
 */
export function TabBar({ items, activeKey, onSelect, onAdd, addLabel = '记一笔' }: TabBarProps) {
  const insets = useSafeAreaInsets()
  const midpoint = Math.ceil(items.length / 2)
  const left = items.slice(0, midpoint)
  const right = items.slice(midpoint)

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      {left.map((item) => (
        <Tab
          key={item.key}
          item={item}
          focused={item.key === activeKey}
          onPress={() => onSelect(item.key)}
        />
      ))}

      <Pressable
        testID="tab-add"
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        onPress={onAdd}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
      >
        <Text style={styles.fabGlyph} allowFontScaling={false}>
          +
        </Text>
      </Pressable>

      {right.map((item) => (
        <Tab
          key={item.key}
          item={item}
          focused={item.key === activeKey}
          onPress={() => onSelect(item.key)}
        />
      ))}
    </View>
  )
}

function Tab({
  item,
  focused,
  onPress,
}: {
  item: TabBarItem
  focused: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      testID={`tab-${item.key}`}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={item.label}
      onPress={onPress}
      style={styles.tab}
    >
      <TabGlyph shape={item.glyph} focused={focused} />
      <Text style={[styles.label, focused ? styles.labelFocused : styles.labelIdle]}>
        {item.label}
      </Text>
    </Pressable>
  )
}

function TabGlyph({ shape, focused }: { shape: TabGlyphShape; focused: boolean }) {
  const tint = focused ? colors.accent : colors.faint

  if (shape === 'reports')
    return (
      <View style={styles.glyphBox}>
        <View style={styles.barsRow}>
          <View style={[styles.chartBar, { height: 9, backgroundColor: tint }]} />
          <View style={[styles.chartBar, { height: 16, backgroundColor: tint }]} />
          <View style={[styles.chartBar, { height: 12, backgroundColor: tint }]} />
        </View>
      </View>
    )

  if (shape === 'budget')
    return (
      <View style={styles.glyphBox}>
        <View style={[styles.ring, { borderColor: tint }]} />
      </View>
    )

  if (shape === 'profile')
    return (
      <View style={styles.glyphBox}>
        <View style={[styles.head, { backgroundColor: tint }]} />
        <View style={[styles.shoulders, { backgroundColor: tint }]} />
      </View>
    )

  return (
    <View style={styles.glyphBox}>
      <View style={[styles.ledger, { borderColor: tint }]}>
        <View style={[styles.ledgerLine, { backgroundColor: tint }]} />
        <View style={[styles.ledgerLine, styles.ledgerLineShort, { backgroundColor: tint }]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: space.sm + 2,
  },
  tab: { flex: 1, alignItems: 'center', gap: space.xs + 1 },
  label: { fontSize: 11 },
  labelFocused: { color: colors.accent, fontWeight: '600' },
  labelIdle: { color: colors.inkMuted },

  glyphBox: {
    width: GLYPH_BOX,
    height: GLYPH_BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 2.5, height: GLYPH_BOX - 4 },
  chartBar: { width: 4, borderRadius: 1.5 },
  ring: { width: 18, height: 18, borderRadius: radius.pill, borderWidth: 3 },
  head: { width: 8, height: 8, borderRadius: radius.pill, marginBottom: 2 },
  shoulders: { width: 16, height: 8, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  ledger: {
    width: 18,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    paddingHorizontal: 3,
    justifyContent: 'center',
    gap: 3,
  },
  ledgerLine: { height: 2, borderRadius: 1, width: '100%' },
  ledgerLineShort: { width: '60%' },

  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -FAB_LIFT,
    ...elevation.fab,
  },
  fabPressed: { opacity: 0.9 },
  fabGlyph: { color: colors.onAccent, fontSize: 30, lineHeight: 34, fontWeight: '400' },
})
