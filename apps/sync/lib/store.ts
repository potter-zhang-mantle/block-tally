import type { TelemetryEvent } from '@blocktally/core'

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
 * Server-side telemetry inbox. Phase 0 uses an in-memory adapter; Neon will
 * implement the same interface without changing the route handler.
 */
export interface TelemetryStore {
  ingest: (deviceId: string, events: readonly TelemetryEvent[]) => Promise<IngestResult>
  get: (eventId: string) => StoredTelemetryEvent | undefined
  count: () => number
  clear: () => void
}

export function createMemoryTelemetryStore(): TelemetryStore {
  const byId = new Map<string, StoredTelemetryEvent>()

  return {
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

    get(eventId) {
      return byId.get(eventId)
    },

    count() {
      return byId.size
    },

    clear() {
      byId.clear()
    },
  }
}

let store: TelemetryStore = createMemoryTelemetryStore()

export function getTelemetryStore(): TelemetryStore {
  return store
}

/** Test seam — swaps the process-wide store without changing route code. */
export function setTelemetryStore(next: TelemetryStore): void {
  store = next
}
