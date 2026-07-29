import { neon } from '@neondatabase/serverless'
import type { TelemetryEvent, TelemetryParamValue } from '@blocktally/core'
import type { SqlClient } from './sql'
import { TELEMETRY_SCHEMA_SQL } from './sql'
import type { IngestResult, StoredTelemetryEvent, TelemetryStore } from './store'

function createNeonSqlClient(databaseUrl: string): SqlClient {
  const sql = neon(databaseUrl)
  return {
    async query(text, params = []) {
      const rows = await sql.query(text, params)
      return rows as Record<string, unknown>[]
    },
  }
}

/**
 * Postgres-backed telemetry inbox (Neon). Idempotent on `event.id`.
 */
export function createNeonTelemetryStore(
  databaseUrlOrClient: string | SqlClient,
): TelemetryStore {
  const client =
    typeof databaseUrlOrClient === 'string'
      ? createNeonSqlClient(databaseUrlOrClient)
      : databaseUrlOrClient

  let schemaReady: Promise<void> | null = null

  async function ensureSchema(): Promise<void> {
    if (!schemaReady) {
      schemaReady = (async () => {
        // Split so IF NOT EXISTS statements stay independent of a single
        // multi-statement HTTP round-trip (Neon HTTP driver is one-query).
        const statements = TELEMETRY_SCHEMA_SQL.split(';')
          .map((s) => s.trim())
          .filter(Boolean)
        for (const statement of statements) await client.query(statement)
      })().catch((error: unknown) => {
        schemaReady = null
        throw error
      })
    }
    await schemaReady
  }

  return {
    kind: 'neon',

    async ingest(deviceId, events) {
      await ensureSchema()
      if (events.length === 0) return { accepted: 0, duplicates: 0 }

      let accepted = 0
      for (const event of events) {
        const rows = await client.query(
          `INSERT INTO telemetry_events (id, device_id, name, ts, session_id, params)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb)
           ON CONFLICT (id) DO NOTHING
           RETURNING id`,
          [
            event.id,
            deviceId,
            event.name,
            event.ts,
            event.session_id,
            event.params ? JSON.stringify(event.params) : null,
          ],
        )
        if (rows.length > 0) accepted += 1
      }

      return { accepted, duplicates: events.length - accepted } satisfies IngestResult
    },

    async get(eventId) {
      await ensureSchema()
      const rows = await client.query(
        `SELECT id, device_id, name, ts, session_id, params, ingested_at
         FROM telemetry_events WHERE id = $1`,
        [eventId],
      )
      const row = rows[0]
      if (!row) return undefined
      return rowToStored(row)
    },

    async count() {
      await ensureSchema()
      const rows = await client.query(`SELECT count(*)::int AS total FROM telemetry_events`)
      return Number(rows[0]?.total ?? 0)
    },

    async clear() {
      await ensureSchema()
      await client.query(`DELETE FROM telemetry_events`)
    },
  }
}

function asParams(value: unknown): TelemetryEvent['params'] | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const out: Record<string, TelemetryParamValue> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const t = typeof entry
    if (t === 'string' || t === 'number' || t === 'boolean') out[key] = entry as TelemetryParamValue
  }
  return Object.keys(out).length > 0 ? out : undefined
}

function rowToStored(row: Record<string, unknown>): StoredTelemetryEvent {
  const params = asParams(row.params)
  const tsRaw = row.ts
  const ts = typeof tsRaw === 'string' ? Number(tsRaw) : Number(tsRaw)

  const event: TelemetryEvent = {
    id: String(row.id),
    name: String(row.name),
    ts,
    session_id: String(row.session_id),
  }
  if (params) event.params = params

  const ingestedRaw = row.ingested_at
  const ingestedAt =
    ingestedRaw instanceof Date
      ? ingestedRaw.getTime()
      : Date.parse(String(ingestedRaw ?? ''))

  return {
    deviceId: String(row.device_id),
    event,
    ingestedAt: Number.isFinite(ingestedAt) ? ingestedAt : 0,
  }
}
