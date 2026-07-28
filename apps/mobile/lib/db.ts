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
import { openDatabaseSync } from 'expo-sqlite'

export interface AppServices {
  repository: LedgerRepository
  /** Local-only telemetry queue. Deliberately not part of the repository. */
  events: EventLog
  prefs: PrefsStore
  restorer: Restorer
  reset: LedgerReset
}

let services: AppServices | null = null
let ready: Promise<AppServices> | null = null

export function getServices(): Promise<AppServices> {
  if (services) return Promise.resolve(services)
  if (ready) return ready

  ready = (async () => {
    const sqlite = openDatabaseSync('blocktally.db')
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
  })()

  return ready
}

export async function getRepository(): Promise<LedgerRepository> {
  return (await getServices()).repository
}
