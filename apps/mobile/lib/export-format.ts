import { formatMinor } from '@blocktally/core'

/**
 * Serialization for the export files — pure, so the CSV contract in TRD-01 §5
 * (BOM, comment header, quoting) is testable without touching the filesystem.
 */

/** Anything with the fields the exporters read. */
export interface ExportSnapshot {
  transactions: readonly {
    id: string
    kind: string
    amountMinor: number
    currency: string
    occurredAt: number
    categoryId: string | null
    note: string | null
  }[]
}

export interface DiagnosticsEventRow {
  name: string
  ts: number
  sessionId: string
  params: string | null
}

export const CSV_HEADER =
  '# blocktally export v1\nid,kind,amount,currency,occurred_at,category_id,note\n'

/** Excel on Windows needs the BOM to read UTF-8 Chinese correctly. */
export const UTF8_BOM = '﻿'

/** RFC 4180 quoting: wrap in quotes, double any embedded quote. */
function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

export function toCsv(snapshot: ExportSnapshot): string {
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

export interface DiagnosticsPayload {
  schema_version: 1
  exported_at: string
  device_id: string
  events: {
    name: string
    ts: number
    session_id: string
    params: unknown
  }[]
}

/**
 * Telemetry hand-off body. Events only — no accounts, no transactions, no
 * amounts — so 内测 users can share it without shipping their ledger.
 */
export function buildDiagnosticsPayload(input: {
  deviceId: string
  events: readonly DiagnosticsEventRow[]
  exportedAt: Date
}): DiagnosticsPayload {
  return {
    schema_version: 1,
    exported_at: input.exportedAt.toISOString(),
    device_id: input.deviceId,
    events: input.events.map((row) => ({
      name: row.name,
      ts: row.ts,
      session_id: row.sessionId,
      params: row.params ? (JSON.parse(row.params) as unknown) : null,
    })),
  }
}
