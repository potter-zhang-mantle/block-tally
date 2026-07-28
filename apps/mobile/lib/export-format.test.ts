import { describe, expect, it } from 'vitest'
import {
  buildDiagnosticsPayload,
  toCsv,
  UTF8_BOM,
  type ExportSnapshot,
} from './export-format'

function txn(overrides: Partial<ExportSnapshot['transactions'][number]> = {}) {
  return {
    id: 't1',
    kind: 'expense',
    amountMinor: 2350,
    currency: 'CNY',
    occurredAt: Date.parse('2026-07-27T04:30:00Z'),
    categoryId: 'c1',
    note: null,
    ...overrides,
  }
}

describe('toCsv', () => {
  it('starts with the BOM so Excel on Windows reads UTF-8 Chinese', () => {
    const csv = toCsv({ transactions: [] })

    expect(csv.startsWith(UTF8_BOM)).toBe(true)
  })

  it('carries the version comment and column header', () => {
    const lines = toCsv({ transactions: [] }).replace(UTF8_BOM, '').split('\n')

    expect(lines[0]).toBe('# blocktally export v1')
    expect(lines[1]).toBe('id,kind,amount,currency,occurred_at,category_id,note')
  })

  it('writes amounts as decimals, not minor units', () => {
    const row = toCsv({ transactions: [txn({ amountMinor: 2350 })] }).split('\n')[2]!

    expect(row).toContain('23.50')
    expect(row).not.toContain('2350')
  })

  it('writes the timestamp as ISO 8601', () => {
    const row = toCsv({ transactions: [txn()] }).split('\n')[2]!

    expect(row).toContain('2026-07-27T04:30:00.000Z')
  })

  it('quotes notes and escapes embedded quotes', () => {
    // A note containing a comma would otherwise shift every later column.
    const row = toCsv({
      transactions: [txn({ note: 'lunch, with "friends"' })],
    }).split('\n')[2]!

    expect(row).toContain('"lunch, with ""friends"""')
  })

  it('emits an empty quoted cell for a missing note', () => {
    const row = toCsv({ transactions: [txn({ note: null })] }).split('\n')[2]!

    expect(row.endsWith(',""')).toBe(true)
  })

  it('leaves the category cell blank when uncategorised', () => {
    const row = toCsv({ transactions: [txn({ categoryId: null })] }).split('\n')[2]!

    expect(row).toContain(',CNY,2026-07-27T04:30:00.000Z,,')
  })

  it('writes one line per transaction', () => {
    const csv = toCsv({
      transactions: [txn({ id: 'a' }), txn({ id: 'b' }), txn({ id: 'c' })],
    })

    expect(csv.split('\n')).toHaveLength(5) // comment + header + 3 rows
  })

  it('produces header-only output for an empty ledger', () => {
    const csv = toCsv({ transactions: [] })

    expect(csv).toBe(`${UTF8_BOM}# blocktally export v1\nid,kind,amount,currency,occurred_at,category_id,note\n`)
  })
})

describe('buildDiagnosticsPayload', () => {
  const exportedAt = new Date('2026-07-27T10:00:00Z')

  it('parses stored params back into structured json', () => {
    const payload = buildDiagnosticsPayload({
      deviceId: 'device-1',
      events: [
        {
          name: 'txn_saved',
          ts: 1_700_000_000_000,
          sessionId: 's1',
          params: '{"amount_bucket":"10to50","duration_ms":4200}',
        },
      ],
      exportedAt,
    })

    expect(payload.events[0]!.params).toEqual({
      amount_bucket: '10to50',
      duration_ms: 4200,
    })
  })

  it('keeps a paramless event as null rather than an empty object', () => {
    const payload = buildDiagnosticsPayload({
      deviceId: 'device-1',
      events: [{ name: 'app_open', ts: 1, sessionId: 's1', params: null }],
      exportedAt,
    })

    expect(payload.events[0]!.params).toBeNull()
  })

  it('stamps the schema version and export time', () => {
    const payload = buildDiagnosticsPayload({ deviceId: 'd', events: [], exportedAt })

    expect(payload.schema_version).toBe(1)
    expect(payload.exported_at).toBe('2026-07-27T10:00:00.000Z')
    expect(payload.device_id).toBe('d')
  })

  it('carries no ledger data — only event rows', () => {
    const payload = buildDiagnosticsPayload({
      deviceId: 'device-1',
      events: [{ name: 'txn_saved', ts: 1, sessionId: 's1', params: '{"kind":"expense"}' }],
      exportedAt,
    })

    expect(Object.keys(payload).sort()).toEqual([
      'device_id',
      'events',
      'exported_at',
      'schema_version',
    ])
  })
})
