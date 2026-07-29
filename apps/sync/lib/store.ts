import type { TelemetryEvent } from '@blocktally/core'
import { createNeonTelemetryStore } from './neon-store'

export interface StoredTelemetryEvent {
  deviceId: string
  event: TelemetryEvent
  ingestedAt: number
}

export interface IngestResult {
  accepted: number
  duplicates: number
}

/**
 * Server-side telemetry inbox. Memory for local/CI; Neon when DATABASE_URL is set.
 */
export interface TelemetryStore {
  readonly kind: 'memory' | 'neon'
  ingest: (deviceId: string, events: readonly TelemetryEvent[]) => Promise<IngestResult>
  get: (eventId: string) => Promise<StoredTelemetryEvent | undefined>
  count: () => Promise<number>
  clear: () => Promise<void>
}

export function createMemoryTelemetryStore(): TelemetryStore {
  const byId = new Map<string, StoredTelemetryEvent>()

  return {
    kind: 'memory',

    async ingest(deviceId, events) {
      let accepted = 0
      let duplicates = 0
      const now = Date.now()

      for (const event of events) {
        if (byId.has(event.id)) {
          duplicates += 1
          continue
        }
        byId.set(event.id, { deviceId, event, ingestedAt: now })
        accepted += 1
      }

      return { accepted, duplicates }
    },

    async get(eventId) {
      return byId.get(eventId)
    },

    async count() {
      return byId.size
    },

    async clear() {
      byId.clear()
    },
  }
}

let store: TelemetryStore | null = null

export function getTelemetryStorageMode(): 'memory' | 'neon' {
  return process.env.DATABASE_URL?.trim() ? 'neon' : 'memory'
}

/**
 * Lazily builds the process-wide store. Prefer Neon when DATABASE_URL is set;
 * otherwise keep the in-memory adapter so `pnpm dev:sync` works with zero setup.
 */
export function getTelemetryStore(): TelemetryStore {
  if (store) return store
  store = createTelemetryStoreFromEnv()
  return store
}

export function createTelemetryStoreFromEnv(): TelemetryStore {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) return createMemoryTelemetryStore()
  return createNeonTelemetryStore(url)
}

/** Test seam — swaps the process-wide store without changing route code. */
export function setTelemetryStore(next: TelemetryStore): void {
  store = next
}

/** Test seam — forget the cached store so the next get() re-reads env. */
export function resetTelemetryStore(): void {
  store = null
}
