import {
  BOOTSTRAP_SQL,
  createEventLog,
  createPrefsStore,
  createRepository,
  createLedgerReset,
  createRestorer,
  schema,
  seedIfEmpty,
  type AppDatabase,
  type EventLog,
  type LedgerRepository,
  type LedgerReset,
  type PrefsStore,
  type Restorer,
} from '@blocktally/db'
import { drizzle } from 'drizzle-orm/expo-sqlite'
import { File } from 'expo-file-system'
import {
  defaultDatabaseDirectory,
  deleteDatabaseAsync,
  openDatabaseSync,
} from 'expo-sqlite'
import { Platform } from 'react-native'
import {
  getOrCreateDbKey,
  isPlaintextSqliteHeader,
  pragmaKeyStatement,
} from '@/lib/db-key'

export interface AppServices {
  repository: LedgerRepository
  /** Local-only telemetry queue. Deliberately not part of the repository. */
  events: EventLog
  prefs: PrefsStore
  restorer: Restorer
  reset: LedgerReset
}

const DB_NAME = 'blocktally.db'

let services: AppServices | null = null
let ready: Promise<AppServices> | null = null

/**
 * Pre-launch plaintext DBs are disposable. Encrypted files (no SQLite magic)
 * are left alone so a wrong-key open fails loudly instead of wiping data.
 */
async function dropPlaintextDatabaseIfPresent() {
  if (Platform.OS === 'web') return
  const directory = defaultDatabaseDirectory
  if (!directory) return

  const file = new File(directory, DB_NAME)
  if (!file.exists) return

  let bytes: Uint8Array
  try {
    bytes = await file.bytes()
  } catch {
    return
  }

  if (!isPlaintextSqliteHeader(bytes)) return
  await deleteDatabaseAsync(DB_NAME)
}

function openEncryptedDatabase(keyHex: string) {
  const sqlite = openDatabaseSync(DB_NAME)
  sqlite.execSync(pragmaKeyStatement(keyHex))
  return sqlite
}

export function getServices(): Promise<AppServices> {
  if (services) return Promise.resolve(services)
  if (ready) return ready

  ready = (async () => {
    try {
      await dropPlaintextDatabaseIfPresent()

      // SQLCipher is native-only (iOS/Android/macOS). Web keeps plaintext SQLite.
      const sqlite =
        Platform.OS === 'web'
          ? openDatabaseSync(DB_NAME)
          : openEncryptedDatabase(await getOrCreateDbKey())

      sqlite.execSync(BOOTSTRAP_SQL)
      const db = drizzle(sqlite, { schema }) as unknown as AppDatabase
      await seedIfEmpty(db)
      services = {
        repository: createRepository(db, 'mobile-local'),
        events: createEventLog(db),
        prefs: createPrefsStore(db),
        restorer: createRestorer(db, 'mobile-local'),
        reset: createLedgerReset(db),
      }
      return services
    } catch (err) {
      ready = null
      const detail = err instanceof Error ? err.message : String(err)
      if (/无法|密钥|账本/.test(detail)) throw err instanceof Error ? err : new Error(detail)
      throw new Error(`无法打开本地加密账本：${detail}`)
    }
  })()

  return ready
}

export async function getRepository(): Promise<LedgerRepository> {
  return (await getServices()).repository
}
