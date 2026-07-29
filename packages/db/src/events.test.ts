import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { beforeEach, describe, expect, it } from 'vitest'
import { BOOTSTRAP_SQL } from './bootstrap-sql'
import { createEventLog } from './events'
import { createRepository } from './repository'
import { oplog, schema } from './schema'
import { seedIfEmpty } from './seed'

const DAY_MS = 86_400_000

function openTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(BOOTSTRAP_SQL)
  return drizzle(sqlite, { schema })
}

describe('createEventLog', () => {
  let db: ReturnType<typeof openTestDb>
  let events: ReturnType<typeof createEventLog>

  beforeEach(async () => {
    db = openTestDb()
    await seedIfEmpty(db)
    events = createEventLog(db)
  })

  it('stores an event and reads it back', async () => {
    await events.log({ name: 'txn_saved', sessionId: 's1', params: { duration_ms: 2400 } })

    const rows = await events.list()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.name).toBe('txn_saved')
    expect(rows[0]!.sessionId).toBe('s1')
    expect(JSON.parse(rows[0]!.params!)).toEqual({ duration_ms: 2400 })
    expect(rows[0]!.flushedAt).toBeNull()
  })

  it('stores null params when the event carries none', async () => {
    await events.log({ name: 'app_open', sessionId: 's1' })

    const rows = await events.list()
    expect(rows[0]!.params).toBeNull()
  })

  it('never writes to the oplog', async () => {
    // Telemetry is not ledger data: it must not sync to other devices and must
    // not enter the hash chain, or a pruned event would break chain validation.
    await events.log({ name: 'app_open', sessionId: 's1' })

    const ops = await db.select().from(oplog)
    expect(ops).toHaveLength(0)
  })

  it('stays out of the export snapshot', async () => {
    // 导出 is the data-sovereignty promise over the ledger. Telemetry riding
    // along would make the "contains all your transactions" warning wrong.
    await events.log({ name: 'app_open', sessionId: 's1' })

    const snapshot = await createRepository(db, 'test-device').exportSnapshot()
    expect(Object.keys(snapshot)).not.toContain('events')
    expect(JSON.stringify(snapshot)).not.toContain('app_open')
  })

  it('lists newest first and honours the limit', async () => {
    await events.log({ name: 'first', sessionId: 's1', at: 1_000 })
    await events.log({ name: 'second', sessionId: 's1', at: 2_000 })
    await events.log({ name: 'third', sessionId: 's1', at: 3_000 })

    const rows = await events.list(2)
    expect(rows.map((row) => row.name)).toEqual(['third', 'second'])
  })

  it('prunes events older than the cutoff and keeps the rest', async () => {
    const now = Date.now()
    await events.log({ name: 'ancient', sessionId: 's1', at: now - 100 * DAY_MS })
    await events.log({ name: 'recent', sessionId: 's1', at: now - 10 * DAY_MS })

    const removed = await events.prune(now - 90 * DAY_MS)

    expect(removed).toBe(1)
    const rows = await events.list()
    expect(rows.map((row) => row.name)).toEqual(['recent'])
  })

  it('clears everything when the user opts out', async () => {
    await events.log({ name: 'app_open', sessionId: 's1' })
    await events.log({ name: 'txn_saved', sessionId: 's1' })

    await events.clear()

    expect(await events.count()).toBe(0)
  })

  it('counts stored events', async () => {
    await events.log({ name: 'app_open', sessionId: 's1' })
    await events.log({ name: 'app_open', sessionId: 's2' })

    expect(await events.count()).toBe(2)
  })

  it('lists unflushed events oldest first', async () => {
    await events.log({ name: 'first', sessionId: 's1', at: 1_000 })
    await events.log({ name: 'second', sessionId: 's1', at: 2_000 })
    await events.log({ name: 'third', sessionId: 's1', at: 3_000 })

    const rows = await events.listUnflushed(2)
    expect(rows.map((row) => row.name)).toEqual(['first', 'second'])
  })

  it('excludes flushed rows from listUnflushed', async () => {
    await events.log({ name: 'pending', sessionId: 's1', at: 1_000 })
    await events.log({ name: 'done', sessionId: 's1', at: 2_000 })

    const all = await events.listUnflushed()
    const done = all.find((row) => row.name === 'done')
    expect(done).toBeDefined()
    await events.markFlushed([done!.id], 9_000)

    const pending = await events.listUnflushed()
    expect(pending.map((row) => row.name)).toEqual(['pending'])
    expect(pending[0]!.flushedAt).toBeNull()
  })

  it('markFlushed is a no-op for an empty id list', async () => {
    await events.log({ name: 'app_open', sessionId: 's1' })
    await events.markFlushed([])
    expect((await events.listUnflushed())).toHaveLength(1)
  })

  it('does not rewrite an already flushed row', async () => {
    await events.log({ name: 'once', sessionId: 's1', at: 1_000 })
    const [row] = await events.listUnflushed()
    await events.markFlushed([row!.id], 5_000)
    await events.markFlushed([row!.id], 9_000)

    const listed = await events.list()
    expect(listed[0]!.flushedAt).toBe(5_000)
  })
})
