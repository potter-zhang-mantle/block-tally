import { sha256HexSync, utf8Bytes } from './sha256'

/**
 * SHA-256 hex.
 *
 * Prefers Web Crypto (native, fast) and falls back to the pure-JS
 * implementation. The fallback is not theoretical: React Native's Hermes has
 * no `globalThis.crypto`, so the previous `crypto.subtle` call threw on every
 * 记账 while every Node-based unit test passed. Both paths are asserted
 * byte-identical in `sha256.test.ts`.
 */
export async function sha256Hex(input: string): Promise<string> {
  const webCrypto = globalThis.crypto
  if (webCrypto?.subtle) {
    const digest = await webCrypto.subtle.digest('SHA-256', utf8Bytes(input))
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  return sha256HexSync(input)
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
