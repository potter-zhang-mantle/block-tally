import { beforeEach, describe, expect, it, vi } from 'vitest'

const getItemAsync = vi.fn()
const setItemAsync = vi.fn()
const getRandomBytesAsync = vi.fn()

vi.mock('expo-secure-store', () => ({
  getItemAsync: (...args: unknown[]) => getItemAsync(...args),
  setItemAsync: (...args: unknown[]) => setItemAsync(...args),
}))

vi.mock('expo-crypto', () => ({
  getRandomBytesAsync: (...args: unknown[]) => getRandomBytesAsync(...args),
}))

async function load() {
  vi.resetModules()
  return import('./db-key')
}

describe('bytesToHex / pragmaKeyStatement / isPlaintextSqliteHeader', () => {
  it('encodes bytes as lowercase hex', async () => {
    const { bytesToHex } = await load()
    expect(bytesToHex(Uint8Array.of(0x00, 0x0f, 0xff))).toBe('000fff')
  })

  it('builds a SQLCipher raw-key PRAGMA', async () => {
    const { pragmaKeyStatement } = await load()
    const hex = 'a'.repeat(64)
    expect(pragmaKeyStatement(hex)).toBe(`PRAGMA key = "x'${hex}'"`)
    expect(pragmaKeyStatement(hex.toUpperCase())).toBe(`PRAGMA key = "x'${hex}'"`)
  })

  it('rejects malformed key hex', async () => {
    const { pragmaKeyStatement } = await load()
    expect(() => pragmaKeyStatement('deadbeef')).toThrow(/密钥格式无效/)
  })

  it('detects the SQLite magic header', async () => {
    const { isPlaintextSqliteHeader } = await load()
    const encoder = new TextEncoder()
    expect(isPlaintextSqliteHeader(encoder.encode('SQLite format 3\0extra'))).toBe(true)
    expect(isPlaintextSqliteHeader(encoder.encode('not sqlite'))).toBe(false)
    expect(isPlaintextSqliteHeader(new Uint8Array(8))).toBe(false)
  })
})

describe('getOrCreateDbKey', () => {
  beforeEach(() => {
    getItemAsync.mockReset()
    setItemAsync.mockReset()
    getRandomBytesAsync.mockReset()
  })

  it('returns an existing valid key lowercased', async () => {
    const { getOrCreateDbKey, DB_KEY_STORAGE_ID } = await load()
    const hex = 'AB'.repeat(32)
    getItemAsync.mockResolvedValue(hex)

    await expect(getOrCreateDbKey()).resolves.toBe(hex.toLowerCase())
    expect(getItemAsync).toHaveBeenCalledWith(DB_KEY_STORAGE_ID)
    expect(setItemAsync).not.toHaveBeenCalled()
  })

  it('creates and stores a new key when missing', async () => {
    const { getOrCreateDbKey, DB_KEY_STORAGE_ID } = await load()
    getItemAsync.mockResolvedValue(null)
    getRandomBytesAsync.mockResolvedValue(Uint8Array.of(...Array.from({ length: 32 }, (_, i) => i)))
    setItemAsync.mockResolvedValue(undefined)

    const key = await getOrCreateDbKey()
    expect(key).toHaveLength(64)
    expect(setItemAsync).toHaveBeenCalledWith(DB_KEY_STORAGE_ID, key)
  })

  it('rejects a corrupted stored key', async () => {
    const { getOrCreateDbKey } = await load()
    getItemAsync.mockResolvedValue('not-a-key')
    await expect(getOrCreateDbKey()).rejects.toThrow(/密钥已损坏/)
  })

  it('surfaces SecureStore failures', async () => {
    const { getOrCreateDbKey } = await load()
    getItemAsync.mockRejectedValue(new Error('keystore locked'))
    await expect(getOrCreateDbKey()).rejects.toThrow(/无法读写本地数据库密钥/)
  })
})
