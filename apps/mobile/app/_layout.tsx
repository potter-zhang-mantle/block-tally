import { getRepository } from '@/lib/db'
import { RepositoryProvider } from '@/lib/repository-context'
import { colors, space, typography } from '@/lib/theme'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { LedgerRepository } from '@blocktally/db'

const queryClient = new QueryClient()

export default function RootLayout() {
  const [repo, setRepo] = useState<LedgerRepository | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getRepository()
      .then(setRepo)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '数据库初始化失败')
      })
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
