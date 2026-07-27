/** Sync SHA-256 hex (Web Crypto; available in Node 22+ and React Native Hermes). */
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function canonicalOplog(row: {
  opId: string
  hlc: string
  deviceId: string
  tableName: string
  rowId: string
  op: string
  payload: string | null
  prevHash: string
}): string {
  return JSON.stringify({
    deviceId: row.deviceId,
    hlc: row.hlc,
    op: row.op,
    opId: row.opId,
    payload: row.payload,
    prevHash: row.prevHash,
    rowId: row.rowId,
    tableName: row.tableName,
  })
}
