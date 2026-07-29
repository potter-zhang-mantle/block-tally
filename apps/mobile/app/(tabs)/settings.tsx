import { Card, ListGroup, ListRow, Toggle } from '@/components/ui'
import { notify } from '@/lib/alert'
import { EVENTS, isAnalyticsEnabled, setAnalyticsEnabled, track } from '@/lib/analytics'
import { exportCsv, exportDiagnostics, exportJson } from '@/lib/export'
import {
  useAccounts,
  useCanRestore,
  useCategories,
  useLedgerPeriod,
  useSettings,
  useTxnCount,
} from '@/lib/queries'
import { useRepository } from '@/lib/repository-context'
import { applyRestore, clearLedger, pickBackup } from '@/lib/restore'
import { colors, radius, space, typography } from '@/lib/theme'
import { chainModule } from '@blocktally/chain'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

/** A corrupt file can yield twenty validation errors; show only the first few. */
const MAX_SHOWN_ERRORS = 5

/**
 * §06 screen 11 — 我的.
 * 「你的数据现在在哪」turns the local-first invariant into visible state, and
 * export rows are labelled free because they never sit behind the paywall.
 */
export default function ProfileScreen() {
  const repo = useRepository()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [analyticsOn, setAnalyticsOn] = useState(isAnalyticsEnabled)

  const { startDay } = useLedgerPeriod()
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const txnCountQuery = useTxnCount()

  const settingsQuery = useSettings()
  const canRestoreQuery = useCanRestore()
  const localCount = txnCountQuery.data ?? 0
  const canRestore = canRestoreQuery.data ?? false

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
                track(EVENTS.exportDone, { format: kind })
                notify('已导出', uri)
              } catch (error: unknown) {
                notify('导出失败', error instanceof Error ? error.message : '未知错误')
              } finally {
                setBusy(false)
              }
            })()
          },
        },
      ],
    )
  }

  /**
   * 换机 restore (TRD-01 §5). Replace-only: the picker is offered on an empty
   * ledger, and the confirmation states plainly what will be overwritten.
   */
  function handleRestore() {
    void (async () => {
      setBusy(true)
      try {
        const picked = await pickBackup()
        if (picked.status === 'cancelled') return
        if (picked.status === 'invalid') {
          notify('这个文件不能用', // Cap the list: a corrupt file can produce twenty lines.
            picked.errors.slice(0, MAX_SHOWN_ERRORS).join('\n') +
              (picked.errors.length > MAX_SHOWN_ERRORS
                ? `\n…还有 ${picked.errors.length - MAX_SHOWN_ERRORS} 个问题`
                : ''))
          return
        }

        Alert.alert('确认恢复', `${picked.summary}\n\n恢复会用备份替换本机现有的账户和分类。`, [
          { text: '取消', style: 'cancel' },
          {
            text: '恢复',
            onPress: () => {
              void (async () => {
                setBusy(true)
                try {
                  const summary = await applyRestore(picked.backup)
                  await queryClient.invalidateQueries()
                  notify('恢复完成', `已恢复 ${summary.transactions} 笔账目。`)
                } catch (error: unknown) {
                  notify('恢复失败', error instanceof Error ? error.message : '未知错误')
                } finally {
                  setBusy(false)
                }
              })()
            },
          },
        ])
      } catch (error: unknown) {
        notify('打不开文件', error instanceof Error ? error.message : '未知错误')
      } finally {
        setBusy(false)
      }
    })()
  }

  /**
   * Irreversible, so it asks twice: the first alert states the consequence and
   * points at 导出, the second is the point of no return. Two taps is
   * deliberate friction — there is no undo and no cloud copy in Phase 0.
   */
  function handleClearLedger() {
    Alert.alert(
      '清空本机账本',
      `这会删掉本机全部账目、预算、账户和分类，共 ${localCount} 笔账目，且无法恢复。\n\n本机没有云端备份。建议先导出一份 JSON。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '我已备份，继续',
          style: 'destructive',
          onPress: () => confirmClearLedger(),
        },
      ],
    )
  }

  function confirmClearLedger() {
    Alert.alert('真的要清空吗？', '这一步之后就找不回来了。', [
      { text: '算了', style: 'cancel' },
      {
        text: '清空',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true)
            try {
              await clearLedger()
              await queryClient.invalidateQueries()
              notify('已清空', '账本已回到初始状态，分类和默认账户已重建。')
            } catch (error: unknown) {
              notify('清空失败', error instanceof Error ? error.message : '未知错误')
            } finally {
              setBusy(false)
            }
          })()
        },
      },
    ])
  }

  function handleAnalyticsToggle(next: boolean) {
    void (async () => {
      try {
        await setAnalyticsEnabled(next)
        setAnalyticsOn(next)
        if (!next) notify('已关闭', '本机已收集的使用统计也一并删除了。')
      } catch (error: unknown) {
        notify('设置失败', error instanceof Error ? error.message : '请稍后再试')
      }
    })()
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
            testID="row-export-csv"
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
            testID="row-export-json"
            label="导出 JSON（含全部字段）"
            value="免费"
            valueTone="accent"
            onPress={() =>
              busy
                ? undefined
                : confirmExport('JSON', async () => exportJson(await repo.exportSnapshot()))
            }
          />
          <ListRow
            testID="row-restore"
            label="从 JSON 备份恢复"
            value={canRestore ? '换机用' : '账本非空'}
            onPress={() => {
              if (busy) return
              if (!canRestore) {
                notify('账本不是空的', '恢复会替换整个本机账本，只能在空账本上进行。先导出当前数据，再清空本机账本。')
                return
              }
              handleRestore()
            }}
          />
        </ListGroup>

        <ListGroup>
          <ListRow
            label="账户"
            value={`${accountsQuery.data?.length ?? 0} 个`}
            onPress={() => router.push('/accounts')}
          />
          <ListRow
            testID="row-categories"
            label="分类管理"
            value={`${categoriesQuery.data?.length ?? 0} 个`}
            onPress={() => router.push('/categories')}
          />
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
                  notify('云同步还没上线', '端到端加密同步在 Phase 1 提供。')
                }
              />
            }
          />
          <ListRow
            testID="row-clear-ledger"
            label="清空本机账本"
            destructive
            onPress={() => (busy ? undefined : handleClearLedger())}
          />
        </ListGroup>

        <ListGroup>
          <ListRow
            testID="row-analytics"
            label="使用统计"
            value={analyticsOn ? '已开启' : '已关闭'}
            trailing={
              <Toggle
                value={analyticsOn}
                accessibilityLabel="使用统计"
                onValueChange={handleAnalyticsToggle}
              />
            }
          />
          {analyticsOn ? (
            <ListRow
              testID="row-export-diagnostics"
            label="导出诊断数据"
              value="仅统计，无账目"
              onPress={() =>
                busy
                  ? undefined
                  : void (async () => {
                      setBusy(true)
                      try {
                        notify('已导出', await exportDiagnostics())
                      } catch (error: unknown) {
                        notify('导出失败', error instanceof Error ? error.message : '未知错误')
                      } finally {
                        setBusy(false)
                      }
                    })()
              }
            />
          ) : null}
        </ListGroup>

        <Text style={styles.note}>
          使用统计只记录功能用了几次、记一笔花了多久，不含金额原值、商户、备注和自定义分类名。
          开启后会批量上报；关掉即停止并清空本机队列。
        </Text>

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

  note: {
    ...typography.caption,
    color: colors.inkMuted,
    lineHeight: 18,
    paddingHorizontal: space.xs,
    marginTop: -space.xs,
  },
  footer: {
    ...typography.caption,
    color: colors.inkMuted,
    lineHeight: 18,
    paddingHorizontal: space.xs,
    paddingTop: space.sm,
  },
})
