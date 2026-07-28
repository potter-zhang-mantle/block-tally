/**
 * Pure-JS SHA-256 (FIPS 180-4).
 *
 * Exists because React Native's Hermes runtime has no `globalThis.crypto`, so
 * `crypto.subtle.digest` throws there — and the oplog hash chain sits on the
 * write path, which made every 记账 fail on device while every unit test
 * passed under Node. `hash.ts` prefers Web Crypto and falls back to this.
 *
 * Keeping it inside `@blocktally/db` rather than reaching for `expo-crypto`
 * preserves the dependency direction (TRD-00 §4: packages never import from
 * the app layer or from Expo).
 */

/** First 32 bits of the fractional parts of the cube roots of the first 64 primes. */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

/** First 32 bits of the fractional parts of the square roots of the first 8 primes. */
const INITIAL_HASH = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
])

const BLOCK_BYTES = 64

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits))
}

export function sha256Bytes(message: Uint8Array): Uint8Array {
  // Padding: 0x80, zeros, then the 64-bit big-endian bit length.
  const bitLength = message.length * 8
  // Smallest multiple of 64 that fits the message + 0x80 + the 8-byte length.
  // Rounding up matters exactly when (length + 9) is already a multiple of 64
  // — e.g. 55 bytes — where an extra block would change the digest.
  const paddedLength = Math.ceil((message.length + 9) / BLOCK_BYTES) * BLOCK_BYTES
  const padded = new Uint8Array(paddedLength)
  padded.set(message)
  padded[message.length] = 0x80

  // Lengths beyond 2^32 bits cannot occur here (inputs are oplog rows), so the
  // high word stays zero.
  const view = new DataView(padded.buffer)
  view.setUint32(paddedLength - 4, bitLength >>> 0, false)
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false)

  const hash = INITIAL_HASH.slice()
  const w = new Uint32Array(64)

  for (let offset = 0; offset < paddedLength; offset += BLOCK_BYTES) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false)

    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15] as number
      const w2 = w[i - 2] as number
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3)
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10)
      w[i] = ((w[i - 16] as number) + s0 + (w[i - 7] as number) + s1) >>> 0
    }

    let [a, b, c, d, e, f, g, h] = hash as unknown as number[]

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e as number, 6) ^ rotr(e as number, 11) ^ rotr(e as number, 25)
      const ch = ((e as number) & (f as number)) ^ (~(e as number) & (g as number))
      const temp1 = ((h as number) + S1 + ch + (K[i] as number) + (w[i] as number)) >>> 0
      const S0 = rotr(a as number, 2) ^ rotr(a as number, 13) ^ rotr(a as number, 22)
      const maj =
        ((a as number) & (b as number)) ^
        ((a as number) & (c as number)) ^
        ((b as number) & (c as number))
      const temp2 = (S0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = ((d as number) + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    hash[0] = ((hash[0] as number) + (a as number)) >>> 0
    hash[1] = ((hash[1] as number) + (b as number)) >>> 0
    hash[2] = ((hash[2] as number) + (c as number)) >>> 0
    hash[3] = ((hash[3] as number) + (d as number)) >>> 0
    hash[4] = ((hash[4] as number) + (e as number)) >>> 0
    hash[5] = ((hash[5] as number) + (f as number)) >>> 0
    hash[6] = ((hash[6] as number) + (g as number)) >>> 0
    hash[7] = ((hash[7] as number) + (h as number)) >>> 0
  }

  const out = new Uint8Array(32)
  const outView = new DataView(out.buffer)
  for (let i = 0; i < 8; i += 1) outView.setUint32(i * 4, hash[i] as number, false)
  return out
}

export function toHex(bytes: Uint8Array): string {
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return hex
}

/**
 * UTF-8 encode without depending on `TextEncoder` being present.
 *
 * The `ArrayBuffer` type argument keeps the result assignable to `BufferSource`
 * for `crypto.subtle.digest`.
 */
export function utf8Bytes(input: string): Uint8Array<ArrayBuffer> {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(input)

  const bytes: number[] = []
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i)
    if (code < 0x80) bytes.push(code)
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    else if (code < 0xd800 || code >= 0xe000)
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    else {
      i += 1
      code = 0x10000 + (((code & 0x3ff) << 10) | (input.charCodeAt(i) & 0x3ff))
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    }
  }
  return new Uint8Array(bytes)
}

export function sha256HexSync(input: string): string {
  return toHex(sha256Bytes(utf8Bytes(input)))
}
