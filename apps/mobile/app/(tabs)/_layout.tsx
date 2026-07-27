import { colors } from '@/lib/theme'
import { Tabs } from 'expo-router'
import { Text } from 'react-native'

function TabLabel({ label, focused }: { label: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 11, color: focused ? colors.accent : colors.muted, fontWeight: focused ? '700' : '500' }}>
      {label}
    </Text>
  )
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.ink, fontWeight: '700' },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '块账',
          tabBarLabel: ({ focused }) => <TabLabel label="首页" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: '报表',
          tabBarLabel: ({ focused }) => <TabLabel label="报表" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: '设置',
          tabBarLabel: ({ focused }) => <TabLabel label="设置" focused={focused} />,
        }}
      />
    </Tabs>
  )
}
