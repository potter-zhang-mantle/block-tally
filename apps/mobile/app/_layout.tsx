import {
  acknowledgeAnalyticsNotice,
  EVENTS,
  flushPendingEvents,
  initAnalytics,
  needsAnalyticsNotice,
  setAnalyticsEnabled,
  track,
} from '@/lib/analytics'
import { getServices } from '@/lib/db'
import { RepositoryProvider } from '@/lib/repository-context'
import { colors, space, typography } from '@/lib/theme'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, AppState, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { LedgerRepository } from '@blocktally/db'

const queryClient = new QueryClient()

/**
 * First-launch disclosure (PIPL 告知). Runs once; declining switches telemetry
 * off immediately rather than deferring to the 设置 toggle.
 */
function showAnalyticsNotice(): void {
  Alert.alert(
    '关于使用统计',
    '为了知道记账够不够快，我们会记录匿名的使用统计：功能用了几次、记一笔花了多久。\n\n不含金额原值、商户、备注和你自定义的分类名。开启后会批量上报到我们的服务器；你随时可以在「我的」里关掉并清空。',
    [
      {
        text: '不参与',
        style: 'cancel',
        onPress: () => {
          void setAnalyticsEnabled(false).finally(() => void acknowledgeAnalyticsNotice())
        },
      },
      { text: '好', onPress: () => void acknowledgeAnalyticsNotice() },
    ],
  )
}

export default function RootLayout() {
  const [repo, setRepo] = useState<LedgerRepository | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getServices()
      .then(async (services) => {
        // Before setRepo: 设置 reads the toggle synchronously, so rendering the
        // tree first would let it show 已关闭 while telemetry is in fact on.
        await initAnalytics(services)
        setRepo(services.repository)
        track(EVENTS.appOpen, { cold: true })
        if (needsAnalyticsNotice()) showAnalyticsNotice()
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '数据库初始化失败')
      })
  }, [])

  // Flush again when returning to the foreground — cold start already tried once,
  // but events logged while backgrounded still need a path out.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void flushPendingEvents()
    })
    return () => sub.remove()
  }, [])

  if (error)
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
      </View>
    )

  if (!repo)
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.hint}>正在准备账本…</Text>
      </View>
    )

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <RepositoryProvider value={repo}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.canvas },
              headerTitleStyle: { color: colors.ink, fontWeight: '700' },
              headerTintColor: colors.accent,
              headerShadowVisible: false,
              // Without this the chevron is labelled with the route group name.
              headerBackButtonDisplayMode: 'minimal',
              contentStyle: { backgroundColor: colors.canvas },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="add" options={{ presentation: 'modal', headerShown: false }} />
            <Stack.Screen name="accounts" options={{ title: '账户' }} />
            <Stack.Screen name="categories" options={{ title: '分类管理' }} />
            <Stack.Screen name="txn/[id]" options={{ title: '明细' }} />
          </Stack>
        </RepositoryProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xxl,
    backgroundColor: colors.canvas,
  },
  error: { ...typography.body, color: colors.danger, textAlign: 'center' },
  hint: { ...typography.body, color: colors.inkMuted, marginTop: space.md },
})
