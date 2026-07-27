import { formatMinor } from '@blocktally/core'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** Anything with the fields the exporters read. */
export interface ExportSnapshot {
  transactions: ReadonlyArray<{
    id: string
    kind: string
    amountMinor: number
    currency: string
    occurredAt: number
    categoryId: string | null
    note: string | null
  }>
}

const CSV_HEADER = '# blocktally export v1\nid,kind,amount,currency,occurred_at,category_id,note\n'
/** Excel on Windows needs the BOM to read UTF-8 Chinese correctly. */
const UTF8_BOM = '﻿'

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

function toCsv(snapshot: ExportSnapshot): string {
  const lines = snapshot.transactions.map((txn) =>
    [
      txn.id,
      txn.kind,
      formatMinor(txn.amountMinor),
      txn.currency,
      new Date(txn.occurredAt).toISOString(),
      txn.categoryId ?? '',
      csvCell(txn.note ?? ''),
    ].join(','),
  )
  return `${UTF8_BOM}${CSV_HEADER}${lines.join('\n')}`
}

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
