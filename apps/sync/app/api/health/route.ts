import { NextResponse } from 'next/server'
import { getTelemetryStorageMode } from '@/lib/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'blocktally-sync',
    storage: getTelemetryStorageMode(),
  })
}
