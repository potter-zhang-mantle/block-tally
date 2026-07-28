import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha256Hex } from './hash'
import { sha256HexSync } from './sha256'

/** Reference implementation for differential testing. */
function nodeSha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex')
}

/**
 * NIST FIPS 180-4 / RFC 6234 test vectors. A hand-rolled digest is only
 * trustworthy against published vectors — and the fallback must agree with
 * Web Crypto byte for byte, or a device that switched implementations would
 * compute a different oplog chain than the one it wrote yesterday.
 */
const VECTORS: ReadonlyArray<readonly [string, string]> = [
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  [
    'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  ],
  [
    'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
    'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1',
  ],
]

describe('sha256HexSync', () => {
  it.each(VECTORS)('matches the published digest for %j', (input, expected) => {
    expect(sha256HexSync(input)).toBe(expected)
  })

  it('hashes one million a — the long FIPS vector', () => {
    expect(sha256HexSync('a'.repeat(1_000_000))).toBe(
      'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
    )
  })

  it('agrees with node:crypto across every padding boundary', () => {
    // 55 is the largest single-block payload, 56 forces a second block, and
    // 64 lands exactly on one. Compared against a reference implementation
    // rather than hand-written digests.
    for (const length of [0, 1, 54, 55, 56, 63, 64, 65, 119, 120, 128, 1000]) {
      const input = 'a'.repeat(length)
      expect(sha256HexSync(input), `length ${length}`).toBe(nodeSha256(input))
    }
  })

  it('encodes multi-byte UTF-8 identically to node:crypto', () => {
    // Chinese notes and emoji reach the digest through the oplog payload.
    for (const input of ['午饭', '带,逗号 和"引号"', '🍜🥡', '给某某的钱', 'ü'])
      expect(sha256HexSync(input), input).toBe(nodeSha256(input))
  })
})

describe('sha256Hex — the runtime-selected implementation', () => {
  it.each(VECTORS)('agrees with the fallback for %j', async (input) => {
    expect(await sha256Hex(input)).toBe(sha256HexSync(input))
  })

  it('agrees on multi-byte input', async () => {
    for (const input of ['午饭', '带,逗号 和"引号"', '🍜🥡', 'a'.repeat(200)])
      expect(await sha256Hex(input)).toBe(sha256HexSync(input))
  })

  it('still works when the host has no Web Crypto (the Hermes case)', async () => {
    // Reproduces the device failure: Hermes has no `globalThis.crypto`, which
    // made every 记账 throw「Cannot read property 'subtle' of undefined」.
    const original = globalThis.crypto
    try {
      Reflect.deleteProperty(globalThis, 'crypto')
      expect(await sha256Hex('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      )
    } finally {
      Object.defineProperty(globalThis, 'crypto', {
        value: original,
        configurable: true,
        writable: true,
      })
    }
  })

  it('survives a crypto object that lacks subtle', async () => {
    const original = globalThis.crypto
    try {
      Object.defineProperty(globalThis, 'crypto', {
        value: { getRandomValues: original.getRandomValues.bind(original) },
        configurable: true,
        writable: true,
      })
      expect(await sha256Hex('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      )
    } finally {
      Object.defineProperty(globalThis, 'crypto', {
        value: original,
        configurable: true,
        writable: true,
      })
    }
  })
})
