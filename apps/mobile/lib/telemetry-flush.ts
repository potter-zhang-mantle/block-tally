import type { AppServices } from '@/lib/db'
import { sanitizeTelemetryParams, type TelemetryBatch, type TelemetryEvent } from '@blocktally/core'

const FLUSH_BATCH = 100
/** Coalesce rapid track() calls into one POST. */
const FLUSH_DEBOUNCE_MS = 1_500

let log: AppServices['events'] | null = null
let prefs: AppServices['prefs'] | null = null
let isEnabled = false
let flushInFlight: Promise<void> | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let warnedMissingUrl = false

function reportFailure(scope: string, error: unknown): void {
  if (__DEV__) console.warn(`[analytics] ${scope} failed`, error)
}

/** Base URL of apps/sync, or null when flush should stay a no-op. */
export function getSyncBaseUrl(): string | null {
  const raw = process.env.EXPO_PUBLIC_SYNC_URL?.trim()
  if (!raw) return null
  return raw.replace(/\/+$/, '')
}

export function bindFlushContext(input: {
  events: AppServices['events']
  prefs: AppServices['prefs']
  enabled: boolean
}): void {
  log = input.events
  prefs = input.prefs
  isEnabled = input.enabled
}

export function setFlushEnabled(enabled: boolean): void {
  isEnabled = enabled
}

function parseStoredParams(raw: string | null): Record<string, unknown> | undefined {
  if (!raw) return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    return parsed as Record<string, unknown>
  } catch {
    return undefined
  }
}

function toWireEvent(row: {
  id: string
  name: string
  ts: number
  sessionId: string
  params: string | null
}): TelemetryEvent {
  const params = sanitizeTelemetryParams(parseStoredParams(row.params))
  const event: TelemetryEvent = {
    id: row.id,
    name: row.name,
    ts: row.ts,
    session_id: row.sessionId,
  }
  if (params) event.params = params
  return event
}

export interface FlushOptions {
  /** Override for tests. Pass `null` to force a no-op. */
  baseUrl?: string | null
  fetchImpl?: typeof fetch
}

/**
 * Debounced flush after `track()`. Skips the timer when no sync URL is
 * configured so unit tests do not leak dangling timeouts.
 */
export function scheduleFlush(): void {
  if (!isEnabled) return
  if (!getSyncBaseUrl()) {
    warnMissingUrlOnce()
    return
  }

  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void flushPendingEvents()
  }, FLUSH_DEBOUNCE_MS)
}

function warnMissingUrlOnce(): void {
  if (!__DEV__ || warnedMissingUrl) return
  warnedMissingUrl = true
  console.warn(
    '[analytics] flush skipped: set EXPO_PUBLIC_SYNC_URL=http://localhost:3000 and restart Metro',
  )
}

/**
 * Uploads a batch of unflushed events. Never throws. Concurrent callers share
 * one in-flight request so AppState + init cannot double-post the same rows
 * before `markFlushed` lands.
 */
export async function flushPendingEvents(options: FlushOptions = {}): Promise<void> {
  if (flushInFlight) return flushInFlight

  flushInFlight = doFlush(options).finally(() => {
    flushInFlight = null
  })
  return flushInFlight
}

async function doFlush(options: FlushOptions): Promise<void> {
  if (!isEnabled || !log || !prefs) return

  const baseUrl = options.baseUrl !== undefined ? options.baseUrl : getSyncBaseUrl()
  if (!baseUrl) {
    warnMissingUrlOnce()
    return
  }

  try {
    const [devicePrefs, rows] = await Promise.all([prefs.read(), log.listUnflushed(FLUSH_BATCH)])
    if (rows.length === 0) {
      if (__DEV__) console.warn('[analytics] flush: queue empty')
      return
    }

    const batch: TelemetryBatch = {
      device_id: devicePrefs.deviceId,
      events: rows.map(toWireEvent),
    }

    const headers: Record<string, string> = { 'content-type': 'application/json' }
    const token = process.env.EXPO_PUBLIC_TELEMETRY_TOKEN?.trim()
    if (token) headers.authorization = `Bearer ${token}`

    if (__DEV__) console.warn(`[analytics] flushing ${rows.length} → ${baseUrl}/api/telemetry`)

    const fetchImpl = options.fetchImpl ?? fetch
    const response = await fetchImpl(`${baseUrl}/api/telemetry`, {
      method: 'POST',
      headers,
      body: JSON.stringify(batch),
    })

    if (!response.ok) throw new Error(`telemetry HTTP ${response.status}`)

    // 2xx means the server has every id (accepted or already duplicate) — safe
    // to mark the whole batch so a retry does not re-upload forever.
    await log.markFlushed(rows.map((row) => row.id))
    if (__DEV__) console.warn(`[analytics] flushed ${rows.length} events`)
  } catch (error) {
    reportFailure('flush', error)
  }
}
