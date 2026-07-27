import { useRepository } from '@/lib/repository-context'
import { colors } from '@/lib/theme'
import { chainModule } from '@blocktally/chain-stub'
import { formatMinor } from '@blocktally/core'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'

export default function SettingsScreen() {
  const repo = useRepository()
  const [busy, setBusy] = useState(false)

  function confirmExport(kind: 'JSON' | 'CSV', run: () => Promise<void>) {
    Alert.alert(
      `导出 ${kind}`,
      '导出文件为明文，包含全部账目。请妥善保管，勿上传到不可信位置。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '继续导出',
          onPress: () => {
            void (async () => {
              setBusy(true)
              try {
                await run()
              } catch (err) {
                Alert.alert('导出失败', err instanceof Error ? err.message : 'unknown')
              } finally {
                setBusy(false)
              }
            })()
          },
        },
      ],
    )
  }

  async function exportJson() {
    const snapshot = await repo.exportSnapshot()
    const file = new File(Paths.cache, 'blocktally-export.json')
    file.create({ overwrite: true })
    file.write(JSON.stringify(snapshot, null, 2))
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri)
    else Alert.alert('已导出', file.uri)
  }

  async function exportCsv() {
    const snapshot = await repo.exportSnapshot()
    const header = '# blocktally export v1\nid,kind,amount,currency,occurred_at,category_id,note\n'
    const lines = snapshot.transactions.map((t) =>
      [
        t.id,
        t.kind,
        formatMinor(t.amountMinor),
        t.currency,
        new Date(t.occurredAt).toISOString(),
        t.categoryId ?? '',
        JSON.stringify(t.note ?? ''),
      ].join(','),
    )
    const file = new File(Paths.cache, 'blocktally-export.csv')
    file.create({ overwrite: true })
    file.write(`\uFEFF${header}${lines.join('\n')}`)
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri)
    else Alert.alert('已导出', file.uri)
  }

  return (
    <View style={styles.root}>
      <Text style={styles.brand}>块账 BlockTally</Text>
      <Text style={styles.tagline}>3 秒记一笔，账本永远是你的。</Text>

      <Pressable
        style={styles.btn}
        accessibilityRole="button"
        accessibilityLabel="导出 JSON"
        onPress={() => confirmExport('JSON', exportJson)}
        disabled={busy}
      >
        <Text style={styles.btnText}>导出 JSON（全量）</Text>
      </Pressable>
      <Pressable
        style={styles.btnSecondary}
        accessibilityRole="button"
        accessibilityLabel="导出 CSV"
        onPress={() => confirmExport('CSV', exportCsv)}
        disabled={busy}
      >
        <Text style={styles.btnSecondaryText}>导出 CSV</Text>
      </Pressable>

      <Text style={styles.meta}>
        链上模块：{chainModule.isEnabled ? '开启' : '已剥离（CN）'} · 导出永远免费
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: 20 },
  brand: { fontSize: 24, fontWeight: '800', color: colors.accent },
  tagline: { color: colors.muted, marginTop: 6, marginBottom: 28 },
  btn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  btnText: { color: '#fff', fontWeight: '700' },
  btnSecondary: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnSecondaryText: { color: colors.ink, fontWeight: '600' },
  meta: { marginTop: 24, color: colors.muted, fontSize: 12, lineHeight: 18 },
})
