import { parseBackup, type BackupParseResult } from '@blocktally/core'

/**
 * Turns raw file text into a validated backup.
 *
 * Split from the file-picking shell so the failure paths a user actually hits
 * — wrong file picked, truncated download, an export from a newer build — are
 * testable without a device.
 */
export function parseBackupText(text: string): BackupParseResult {
  const trimmed = text.trim()
  if (trimmed.length === 0) return { ok: false, errors: ['文件是空的'] }

  let value: unknown
  try {
    value = JSON.parse(trimmed)
  } catch {
    // Almost always a CSV export picked by mistake — say so instead of
    // surfacing「Unexpected token # in JSON at position 0」.
    const hint = trimmed.startsWith('#')
      ? '这看起来是 CSV 导出文件。恢复需要 JSON 备份。'
      : '文件不是有效的 JSON，可能已损坏。'
    return { ok: false, errors: [hint] }
  }

  return parseBackup(value)
}

/** Human-readable count line for the restore confirmation dialog. */
export function describeBackup(backup: {
  accounts: unknown[]
  categories: unknown[]
  transactions: unknown[]
  budgets: unknown[]
  exported_at: string
}): string {
  const when = formatExportedAt(backup.exported_at)
  const counts = `${backup.transactions.length} 笔账目 · ${backup.accounts.length} 个账户 · ${backup.categories.length} 个分类 · ${backup.budgets.length} 个预算`
  return when ? `${when} 导出\n${counts}` : counts
}

function formatExportedAt(iso: string): string | null {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return null

  const date = new Date(ms)
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`
}
