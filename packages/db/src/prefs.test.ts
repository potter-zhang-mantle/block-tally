import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_SQL } from './bootstrap-sql'
import { createPrefsStore } from './prefs'
import { oplog, schema } from './schema'
import { seedIfEmpty } from './seed'

function openTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(BOOTSTRAP_SQL)
  return drizzle(sqlite, { schema })
}

describe('createPrefsStore', () => {
  let db: ReturnType<typeof openTestDb>
  let prefs: ReturnType<typeof createPrefsStore>

  beforeEach(async () => {
    db = openTestDb()
    await seedIfEmpty(db)
    prefs = createPrefsStore(db)
  })

  it('defaults analytics to enabled', async () => {
    // 首启 shows a disclosure sheet; the default has to match what it says.
    expect((await prefs.read()).analyticsEnabled).toBe(true)
  })

  it('mints a random device id on first read and keeps it stable', async () => {
    const first = await prefs.read()
    const second = await prefs.read()

    expect(first.deviceId).toMatch(/^[0-9a-f-]{36}$/)
    expect(second.deviceId).toBe(first.deviceId)
  })

  it('starts with the first-launch disclosure unacknowledged', async () => {
    expect((await prefs.read()).noticeAckedAt).toBeNull()
  })

  it('persists the disclosure acknowledgement', async () => {
    await prefs.update({ noticeAckedAt: 1_700_000_000_000 })

    expect((await prefs.read()).noticeAckedAt).toBe(1_700_000_000_000)
  })

  it('persists an opt-out across reads', async () => {
    await prefs.update({ analyticsEnabled: false })

    expect((await prefs.read()).analyticsEnabled).toBe(false)
  })

  it('keeps the device id when toggling analytics', async () => {
    const before = await prefs.read()

    await prefs.update({ analyticsEnabled: false })

    expect((await prefs.read()).deviceId).toBe(before.deviceId)
  })

  it('never writes to the oplog', async () => {
    // Device-local preferences: a synced device id would defeat its purpose.
    await prefs.update({ analyticsEnabled: false })

    expect(await db.select().from(oplog)).toHaveLength(0)
  })

  it('survives a corrupt json blob instead of throwing', async () => {
    // A truncated write must not brick app start — fall back to defaults.
    await db.run(`UPDATE settings SET json = '{oops' WHERE id = 1`)

    const read = await prefs.read()
    expect(read.analyticsEnabled).toBe(true)
    expect(read.deviceId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('preserves unrelated keys already in the json blob', async () => {
    await db.run(`UPDATE settings SET json = '{"theme":"dark"}' WHERE id = 1`)

    await prefs.update({ analyticsEnabled: false })

    const rows = await db.all<{ json: string }>(`SELECT json FROM settings WHERE id = 1`)
    expect(JSON.parse(rows[0]!.json).theme).toBe('dark')
  })
})
