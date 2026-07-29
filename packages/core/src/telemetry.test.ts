import { describe, expect, it } from 'vitest'
import { parseTelemetryBatch, sanitizeTelemetryParams } from './telemetry'

describe('sanitizeTelemetryParams', () => {
  it('keeps allowlisted scalars', () => {
    expect(
      sanitizeTelemetryParams({
        amount_bucket: 'lt10',
        kind: 'expense',
        duration_ms: 1200,
        has_note: false,
        cold: true,
      }),
    ).toEqual({
      amount_bucket: 'lt10',
      kind: 'expense',
      duration_ms: 1200,
      has_note: false,
      cold: true,
    })
  })

  it('drops unknown keys', () => {
    expect(
      sanitizeTelemetryParams({
        amount_bucket: 'lt10',
        merchant: '星巴克',
        note: '午餐',
      }),
    ).toEqual({ amount_bucket: 'lt10' })
  })

  it('drops non-scalar and non-finite values', () => {
    expect(
      sanitizeTelemetryParams({
        kind: 'expense',
        source: { nested: true },
        duration_ms: Number.NaN,
        category: Number.POSITIVE_INFINITY,
      }),
    ).toEqual({ kind: 'expense' })
  })

  it('returns undefined when nothing remains', () => {
    expect(sanitizeTelemetryParams({ merchant: 'x' })).toBeUndefined()
    expect(sanitizeTelemetryParams(null)).toBeUndefined()
    expect(sanitizeTelemetryParams(undefined)).toBeUndefined()
  })
})

describe('parseTelemetryBatch', () => {
  const valid = {
    device_id: 'device-1',
    events: [
      {
        id: 'evt-1',
        name: 'txn_saved',
        ts: 1_700_000_000_000,
        session_id: 'sess-1',
        params: { amount_bucket: 'lt10', merchant: 'drop-me' },
      },
    ],
  }

  it('accepts a valid batch and sanitizes params', () => {
    const result = parseTelemetryBatch(valid)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.batch.device_id).toBe('device-1')
    expect(result.batch.events[0]!.params).toEqual({ amount_bucket: 'lt10' })
  })

  it('rejects a non-object body', () => {
    expect(parseTelemetryBatch(null).ok).toBe(false)
    expect(parseTelemetryBatch([]).ok).toBe(false)
  })

  it('rejects an empty events array', () => {
    const result = parseTelemetryBatch({ device_id: 'd', events: [] })
    expect(result).toEqual({ ok: false, error: 'events must not be empty' })
  })

  it('rejects more than 100 events', () => {
    const events = Array.from({ length: 101 }, (_, i) => ({
      id: `e${i}`,
      name: 'app_open',
      ts: i,
      session_id: 's',
    }))
    const result = parseTelemetryBatch({ device_id: 'd', events })
    expect(result.ok).toBe(false)
  })

  it('rejects a missing event id', () => {
    const result = parseTelemetryBatch({
      device_id: 'd',
      events: [{ name: 'app_open', ts: 1, session_id: 's' }],
    })
    expect(result.ok).toBe(false)
  })
})
