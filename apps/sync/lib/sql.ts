/**
 * Minimal SQL surface used by the Neon telemetry store.
 * Lets unit tests inject a fake without opening a real database.
 */
export interface SqlClient {
  query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>
}

export const TELEMETRY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS telemetry_events (
  id          TEXT PRIMARY KEY,
  device_id   TEXT NOT NULL,
  name        TEXT NOT NULL,
  ts          BIGINT NOT NULL,
  session_id  TEXT NOT NULL,
  params      JSONB,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS telemetry_events_device_ts
  ON telemetry_events (device_id, ts DESC);

CREATE INDEX IF NOT EXISTS telemetry_events_name_ts
  ON telemetry_events (name, ts DESC);
`
