/** UUIDv7-style id: time-ordered hex string, good enough for local ledger keys. */
export function createId(): string {
  const ms = Date.now()
  const timeHex = ms.toString(16).padStart(12, '0')
  const rand = cryptoRandom(20)
  return `${timeHex.slice(0, 8)}-${timeHex.slice(8, 12)}-7${rand.slice(0, 3)}-${rand.slice(3, 7)}-${rand.slice(7, 19)}`
}

function cryptoRandom(byteLength: number): string {
  const bytes = new Uint8Array(byteLength)
  if (typeof globalThis.crypto?.getRandomValues === 'function')
    globalThis.crypto.getRandomValues(bytes)
  else {
    for (let i = 0; i < byteLength; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function nowMs(): number {
  return Date.now()
}
