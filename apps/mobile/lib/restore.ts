import { describeBackup, parseBackupText } from '@/lib/backup-text'
import { getServices } from '@/lib/db'
import type { LedgerBackup } from '@blocktally/core'
import type { RestoreSummary } from '@blocktally/db'
import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'

export type PickBackupResult =
  | { status: 'cancelled' }
  | { status: 'invalid'; errors: string[] }
  | { status: 'ok'; backup: LedgerBackup; summary: string }

/**
 * Opens the system file picker and validates the chosen file.
 *
 * Nothing is written here — the caller shows a confirmation with `summary`
 * first, because a restore replaces the whole local ledger.
 */
export async function pickBackup(): Promise<PickBackupResult> {
  const picked = await DocumentPicker.getDocumentAsync({
    // Some providers hand back octet-stream for .json, so accept anything and
    // let the parser reject what it cannot read.
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  })
  if (picked.canceled) return { status: 'cancelled' }

  const asset = picked.assets[0]
  if (!asset) return { status: 'cancelled' }

  let text: string
  try {
    text = await new File(asset.uri).text()
  } catch (error: unknown) {
    return {
      status: 'invalid',
      errors: [error instanceof Error ? `读不到文件：${error.message}` : '读不到所选文件'],
    }
  }

  const parsed = parseBackupText(text)
  if (!parsed.ok) return { status: 'invalid', errors: parsed.errors }

  return {
    status: 'ok',
    backup: parsed.backup,
    summary: describeBackup(parsed.backup),
  }
}

export async function canRestore(): Promise<boolean> {
  return (await getServices()).restorer.canRestore()
}

export async function applyRestore(backup: LedgerBackup): Promise<RestoreSummary> {
  return (await getServices()).restorer.restore(backup)
}

/** Destructive and irreversible — call only behind an explicit confirmation. */
export async function clearLedger(): Promise<void> {
  return (await getServices()).reset.clearLedger()
}
