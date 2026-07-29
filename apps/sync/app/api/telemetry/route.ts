import { parseTelemetryBatch } from '@blocktally/core'
import { NextResponse } from 'next/server'
import { authorizeTelemetryRequest } from '@/lib/auth'
import { getTelemetryRateLimiter } from '@/lib/rate-limit'
import { getTelemetryStore } from '@/lib/store'

export async function POST(request: Request) {
  if (!authorizeTelemetryRequest(request))
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 })
  }

  const parsed = parseTelemetryBatch(body)
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { batch } = parsed
  if (!getTelemetryRateLimiter().allow(batch.device_id))
    return NextResponse.json({ error: 'rate limit exceeded' }, { status: 429 })

  const result = await getTelemetryStore().ingest(batch.device_id, batch.events)
  // Local debugging: watch the sync terminal, not Metro.
  console.warn(
    `[telemetry] device=${batch.device_id.slice(0, 8)}… events=${batch.events.length} accepted=${result.accepted} duplicates=${result.duplicates}`,
  )
  return NextResponse.json(result)
}
