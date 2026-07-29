-- Anonymous telemetry inbox for apps/sync (TRD-01 §1).
-- Apply with: pnpm --filter @blocktally/sync db:migrate
-- Or leave unset DATABASE_URL and the Neon store will CREATE IF NOT EXISTS on first ingest.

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
