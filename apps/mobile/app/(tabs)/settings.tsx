import { Card, ListGroup, ListRow, Toggle } from '@/components/ui'
import { exportCsv, exportJson } from '@/lib/export'
import { useAccounts, useCategories, useLedgerPeriod, useSettings, useTxnCount } from '@/lib/queries'
import { useRepository } from '@/lib/repository-context'
import { colors, radius, space, typography } from '@/lib/theme'
import { chainModule } from '@blocktally/chain-stub'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

/**
 * §06 screen 11 — 我的.
 * 「你的数据现在在哪」turns the local-first invariant into visible state, and
 * export rows are labelled free because they never sit behind the paywall.
 */
export default function ProfileScreen() {
  const repo = useRepository()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const { startDay } = useLedgerPeriod()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const txnCountQuery = useTxnCount()

  const settingsQuery = useSettings()
  const localCount = txnCountQuery.data ?? 0

  function confirmExport(kind: 'JSON' | 'CSV', run: () => Promise<string>) {
    Alert.alert(
      `导出 ${kind}`,
      '导出文件是明文，包含全部账目。请妥善保管，不要传到不可信的位置。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '继续导出',
          onPress: () => {
            void (async () => {
              setBusy(true)
              try {
                const uri = await run()
                Alert.alert('已导出', uri)
              } catch (error: unknown) {
                Alert.alert('导出失败', error instanceof Error ? error.message : '未知错误')
              } finally {
                setBusy(false)
              }
            })()
          },
        },
      ],
    )
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>我的</Text>

        <Card style={styles.dataCard}>
          <View style={styles.dataHeader}>
            <View style={styles.dot} />
            <Text style={styles.dataTitle}>你的数据现在在哪</Text>
          </View>
          <View style={styles.dataTiles}>
            <DataTile value={String(localCount)} label="笔账目 · 本机" />
            <DataTile value="0" label="笔在云端" />
          </View>
          <Text style={styles.dataHint}>
            未开启同步。开启后上传的是密文，我们看不到内容。
          </Text>
        </Card>

        <ListGroup>
          <ListRow
            label="导出 CSV"
            value="免费 · 无限制"
            valueTone="accent"
            onPress={() =>
              busy
                ? undefined
                : confirmExport('CSV', async () => exportCsv(await repo.exportSnapshot()))
            }
          />
          <ListRow
            label="导出 JSON（含全部字段）"
            value="免费"
            valueTone="accent"
            onPress={() =>
              busy
                ? undefined
                : confirmExport('JSON', async () => exportJson(await repo.exportSnapshot()))
            }
          />
        </ListGroup>

        <ListGroup>
          <ListRow
            label="账户"
            value={`${accountsQuery.data?.length ?? 0} 个`}
            onPress={() => router.push('/accounts')}
          />
          <ListRow label="分类管理" value={`${categoriesQuery.data?.length ?? 0} 个`} />
          <ListRow label="本位币" value={settingsQuery.data?.baseCurrency ?? 'CNY'} />
          <ListRow label="记账月起始日" value={`每月 ${startDay} 日`} />
        </ListGroup>

        <ListGroup>
          <ListRow
            label="云同步"
            value="未开启"
            trailing={
              <Toggle
                value={false}
                accessibilityLabel="云同步"
                onValueChange={() =>
                  Alert.alert('云同步还没上线', '端到端加密同步在 Phase 1 提供。')
                }
              />
            }
          />
          <ListRow
            label="清空本机账本"
            destructive
            onPress={() =>
              Alert.alert(
                '清空本机账本',
                '这会删掉本机全部账目，且无法恢复。建议先导出一份。',
                [{ text: '知道了', style: 'cancel' }],
              )
            }
          />
        </ListGroup>

        <Text style={styles.footer}>
          链上模块：{chainModule.isEnabled ? '开启' : '已剥离（CN 版）'} · 导出永远免费
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

function DataTile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  )
}

const DOT = 8

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: {
    paddingHorizontal: space.screen,
    paddingBottom: space.xxxl,
    gap: space.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    paddingHorizontal: space.xs,
    paddingTop: space.sm - 2,
    paddingBottom: space.md + 2,
  },

  dataCard: { gap: space.md, padding: space.lg },
  dataHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2 },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.pill,
    backgroundColor: colors.onAccentSoft,
  },
  dataTitle: { ...typography.bodyStrong, fontWeight: '700', color: colors.ink },
  dataTiles: { flexDirection: 'row', gap: space.sm + 2 },
  tile: {
    flex: 1,
    backgroundColor: colors.accentSoft,
    borderRadius: 12,
    padding: space.md + 2,
  },
  tileValue: { ...typography.amount, fontSize: 20, color: colors.accent },
  tileLabel: { ...typography.caption, color: colors.inkSoft, marginTop: 3 },
  dataHint: { ...typography.caption, color: colors.inkMuted, lineHeight: 19 },

  footer: {
    ...typography.caption,
    color: colors.inkMuted,
    lineHeight: 18,
    paddingHorizontal: space.xs,
    paddingTop: space.sm,
  },
})
