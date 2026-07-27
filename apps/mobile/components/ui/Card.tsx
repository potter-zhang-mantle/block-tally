import { colors, radius, space, typography } from '@/lib/theme'
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

export type CardTone = 'surface' | 'accent' | 'warn' | 'sunken'

export interface CardProps {
  children: React.ReactNode
  tone?: CardTone
  /** Large radius for hero cards and sheets (§04: 22). */
  hero?: boolean
  style?: StyleProp<ViewStyle>
}

/** §05 卡片. A bordered surface — never a shadow, lists stay flat. */
export function Card({ children, tone = 'surface', hero = false, style }: CardProps) {
  return (
    <View style={[styles.base, hero && styles.hero, toneStyles[tone], style]}>{children}</View>
  )
}

export interface SectionHeaderProps {
  title: string
  /** Optional right-hand affordance, e.g. `全部 ›`. */
  trailing?: React.ReactNode
  style?: StyleProp<ViewStyle>
}

export function SectionHeader({ title, trailing, style }: SectionHeaderProps) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {trailing}
    </View>
  )
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.card,
  },
  hero: { borderRadius: radius.sheet, padding: space.card + 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    paddingTop: space.xxl - 2,
    paddingBottom: space.md,
  },
  sectionTitle: { ...typography.titleSm, color: colors.ink },
})

const toneStyles = StyleSheet.create({
  surface: { backgroundColor: colors.surface, borderColor: colors.border },
  accent: { backgroundColor: colors.accent, borderColor: colors.accent },
  warn: { backgroundColor: colors.surface, borderColor: colors.warnBorder },
  sunken: { backgroundColor: colors.sunken, borderColor: colors.sunken },
})
