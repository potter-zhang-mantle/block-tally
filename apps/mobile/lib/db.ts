import {
  BOOTSTRAP_SQL,
  createRepository,
  schema,
  seedIfEmpty,
  type AppDatabase,
  type LedgerRepository,
} from '@blocktally/db'
import { drizzle } from 'drizzle-orm/expo-sqlite'
import { openDatabaseSync } from 'expo-sqlite'

let repository: LedgerRepository | null = null
let ready: Promise<LedgerRepository> | null = null

export function getRepository(): Promise<LedgerRepository> {
  if (repository) return Promise.resolve(repository)
  if (ready) return ready

  ready = (async () => {
    const sqlite = openDatabaseSync('blocktally.db')
    sqlite.execSync(BOOTSTRAP_SQL)
    const db = drizzle(sqlite, { schema }) as unknown as AppDatabase
    await seedIfEmpty(db)
    repository = createRepository(db, 'mobile-local')
    return repository
  })()

  return ready
}
