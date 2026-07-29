import { getServices } from '@/lib/db'
import { buildDiagnosticsPayload, toCsv, type ExportSnapshot } from '@/lib/export-format'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

export type { ExportSnapshot }

/**
 * Writes an export to the cache directory and hands it to the share sheet.
 * Returns the file URI so the caller can report it when sharing is unavailable.
 */
async function writeAndShare(filename: string, contents: string): Promise<string> {
  const file = new File(Paths.cache, filename)
  file.create({ overwrite: true })
  file.write(contents)
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri)
  return file.uri
}

export function exportJson(snapshot: unknown): Promise<string> {
  return writeAndShare('blocktally-export.json', JSON.stringify(snapshot, null, 2))
}

export function exportCsv(snapshot: ExportSnapshot): Promise<string> {
  return writeAndShare('blocktally-export.csv', toCsv(snapshot))
}

/**
 * Offline hand-off when automatic flush is unavailable (no EXPO_PUBLIC_SYNC_URL
 * or the ingest endpoint is down). 内测 can still share this file so D30 /
 * 记账时长 gates stay measurable (TRD-01 §1).
 */
export async function exportDiagnostics(): Promise<string> {
  const { events, prefs } = await getServices()
  const [rows, devicePrefs] = await Promise.all([events.list(), prefs.read()])

  const payload = buildDiagnosticsPayload({
    deviceId: devicePrefs.deviceId,
    events: rows,
    exportedAt: new Date(),
  })
  return writeAndShare('blocktally-diagnostics.json', JSON.stringify(payload, null, 2))
}
