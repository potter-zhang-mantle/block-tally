import { TabBar, type TabBarItem } from '@/components/ui'
import { Tabs, useRouter } from 'expo-router'

/**
 * §05 导航 — 账本 / 报表 / [+] / 预算 / 我的.
 * The Global edition swaps the fourth tab for Wallets; the CN build never
 * ships that route, so the difference is a single entry in this list.
 */
const TAB_ITEMS: ReadonlyArray<TabBarItem> = [
  { key: 'index', label: '账本', glyph: 'ledger' },
  { key: 'stats', label: '报表', glyph: 'reports' },
  { key: 'budget', label: '预算', glyph: 'budget' },
  { key: 'settings', label: '我的', glyph: 'profile' },
]

export default function TabLayout() {
  const router = useRouter()

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <TabBar
          items={TAB_ITEMS}
          activeKey={state.routes[state.index]?.name ?? 'index'}
          onSelect={(key) => navigation.navigate(key)}
          onAdd={() => router.push('/add')}
        />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="stats" />
      <Tabs.Screen name="budget" />
      <Tabs.Screen name="settings" />
    </Tabs>
  )
}
