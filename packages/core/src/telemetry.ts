/**
 * Wire format for anonymous telemetry ingest (TRD-01 §1).
 *
 * Pure + zero I/O so both apps/mobile and apps/sync share one shape, and the
 * privacy allowlist stays unit-testable without a network.
 */

export type TelemetryParamValue = string | number | boolean

export interface TelemetryEvent {
  id: string
  name: string
  ts: number
  session_id: string
  params?: Record<string, TelemetryParamValue>
}

export interface TelemetryBatch {
  device_id: string
  events: TelemetryEvent[]
}

/**
 * Keys that may leave the device. Anything else is free text or a raw amount
 * and must be dropped before upload (and again on the server).
 */
export const TELEMETRY_PARAM_ALLOWLIST = new Set([
  'amount_bucket',
  'kind',
  'source',
  'category',
  'has_note',
  'duration_ms',
  'cold',
])

export function isTelemetryParamValue(value: unknown): value is TelemetryParamValue {
  const t = typeof value
  return t === 'string' || t === 'number' || t === 'boolean'
}

/**
 * Keeps only allowlisted keys with scalar values. Returns undefined when
 * nothing remains so the wire payload omits an empty object.
 */
export function sanitizeTelemetryParams(
  params: Record<string, unknown> | null | undefined,
): Record<string, TelemetryParamValue> | undefined {
  if (!params) return undefined

  const out: Record<string, TelemetryParamValue> = {}
  for (const [key, value] of Object.entries(params)) {
    if (!TELEMETRY_PARAM_ALLOWLIST.has(key)) continue
    if (!isTelemetryParamValue(value)) continue
    // Numbers must be finite — NaN / Infinity are not JSON-safe scalars we want.
    if (typeof value === 'number' && !Number.isFinite(value)) continue
    out[key] = value
  }

  return Object.keys(out).length > 0 ? out : undefined
}

export interface ParseTelemetryBatchResult {
  ok: true
  batch: TelemetryBatch
}

export interface ParseTelemetryBatchError {
  ok: false
  error: string
}

const MAX_EVENTS_PER_BATCH = 100
const MAX_NAME_LENGTH = 64
const MAX_ID_LENGTH = 64

function isNonEmptyString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

/**
 * Structural parse without zod (keeps `@blocktally/core` dependency-free).
 * Callers that want richer errors can wrap this in their own schema layer.
 */
export function parseTelemetryBatch(input: unknown): ParseTelemetryBatchResult | ParseTelemetryBatchError {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return { ok: false, error: 'body must be an object' }

  const raw = input as Record<string, unknown>
  if (!isNonEmptyString(raw.device_id, MAX_ID_LENGTH))
    return { ok: false, error: 'device_id is required' }

  if (!Array.isArray(raw.events))
    return { ok: false, error: 'events must be an array' }

  if (raw.events.length === 0)
    return { ok: false, error: 'events must not be empty' }

  if (raw.events.length > MAX_EVENTS_PER_BATCH)
    return { ok: false, error: `events must have at most ${MAX_EVENTS_PER_BATCH} items` }

  const events: TelemetryEvent[] = []
  for (const item of raw.events) {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      return { ok: false, error: 'each event must be an object' }

    const row = item as Record<string, unknown>
    if (!isNonEmptyString(row.id, MAX_ID_LENGTH))
      return { ok: false, error: 'event.id is required' }
    if (!isNonEmptyString(row.name, MAX_NAME_LENGTH))
      return { ok: false, error: 'event.name is required' }
    if (typeof row.ts !== 'number' || !Number.isFinite(row.ts))
      return { ok: false, error: 'event.ts must be a finite number' }
    if (!isNonEmptyString(row.session_id, MAX_ID_LENGTH))
      return { ok: false, error: 'event.session_id is required' }

    const params =
      row.params === undefined || row.params === null
        ? undefined
        : sanitizeTelemetryParams(
            typeof row.params === 'object' && !Array.isArray(row.params)
              ? (row.params as Record<string, unknown>)
              : null,
          )

    const event: TelemetryEvent = {
      id: row.id,
      name: row.name,
      ts: row.ts,
      session_id: row.session_id,
    }
    if (params) event.params = params
    events.push(event)
  }

  return {
    ok: true,
    batch: { device_id: raw.device_id, events },
  }
}
