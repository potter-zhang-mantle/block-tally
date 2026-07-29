import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

/** SecureStore id for the local SQLCipher key (hex). Not related to sync MK. */
export const DB_KEY_STORAGE_ID = 'blocktally.db.key'

const KEY_HEX_RE = /^[0-9a-fA-F]{64}$/
const SQLITE_MAGIC = 'SQLite format 3\0'

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * SQLCipher raw-key form. Must run immediately after openDatabase*.
 * @see https://www.zetetic.net/sqlcipher/sqlcipher-api/#key
 */
export function pragmaKeyStatement(keyHex: string): string {
  if (!KEY_HEX_RE.test(keyHex)) throw new Error('数据库密钥格式无效')
  return `PRAGMA key = "x'${keyHex.toLowerCase()}'"`
}

/** True when the on-disk file is still an unencrypted SQLite database. */
export function isPlaintextSqliteHeader(bytes: Uint8Array): boolean {
  if (bytes.length < SQLITE_MAGIC.length) return false
  for (let i = 0; i < SQLITE_MAGIC.length; i++) {
    if (bytes[i] !== SQLITE_MAGIC.charCodeAt(i)) return false
  }
  return true
}

/**
 * Returns a stable 32-byte key as lowercase hex, creating it on first launch.
 * Throws a user-facing error when SecureStore or Crypto fails — never silently
 * fall back to an unencrypted database.
 */
export async function getOrCreateDbKey(): Promise<string> {
  try {
    const existing = await SecureStore.getItemAsync(DB_KEY_STORAGE_ID)
    if (existing) {
      if (!KEY_HEX_RE.test(existing))
        throw new Error('本地数据库密钥已损坏，无法打开账本')
      return existing.toLowerCase()
    }

    const bytes = await Crypto.getRandomBytesAsync(32)
    const hex = bytesToHex(bytes)
    await SecureStore.setItemAsync(DB_KEY_STORAGE_ID, hex)
    return hex
  } catch (err) {
    if (err instanceof Error && /密钥|账本/.test(err.message)) throw err
    const detail = err instanceof Error ? err.message : String(err)
    throw new Error(`无法读写本地数据库密钥：${detail}`)
  }
}
