/**
 * Optional shared secret for ingest. Unset = open (local `pnpm dev`).
 * When set, clients must send `Authorization: Bearer <token>`.
 */
export function authorizeTelemetryRequest(request: Request): boolean {
  const expected = process.env.TELEMETRY_INGEST_TOKEN
  if (!expected) return true

  const header = request.headers.get('authorization')
  if (!header) return false
  const [scheme, token] = header.split(/\s+/, 2)
  if (scheme?.toLowerCase() !== 'bearer') return false
  return token === expected
}
