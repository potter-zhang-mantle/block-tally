import { getRepository } from '@/lib/db'
import { RepositoryProvider } from '@/lib/repository-context'
import { colors } from '@/lib/theme'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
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
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: colors.danger }}>{error}</Text>
      </View>
    )

  if (!repo)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.accent} />
        <Text style={{ marginTop: 12, color: colors.muted }}>正在准备账本…</Text>
      </View>
    )

  return (
    <QueryClientProvider client={queryClient}>
      <RepositoryProvider value={repo}>
        <Stack screenOptions={{ headerTintColor: colors.accent }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="add"
            options={{ presentation: 'modal', title: '记一笔', headerShadowVisible: false }}
          />
          <Stack.Screen name="txn/[id]" options={{ title: '明细' }} />
        </Stack>
      </RepositoryProvider>
    </QueryClientProvider>
  )
}
