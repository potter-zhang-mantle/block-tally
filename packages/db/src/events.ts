import { and, asc, desc, inArray, isNull, lt, sql } from 'drizzle-orm'
import { createId, nowMs } from './id'
import { event } from './schema'
import type { AppDatabase } from './seed'

export type AnalyticsEventRow = typeof event.$inferSelect

export interface LogEventInput {
  name: string
  sessionId: string
  /** Coarse-grained only. See `@blocktally/core` analytics helpers. */
  params?: Record<string, unknown>
  /** Override the timestamp. Tests use it; callers should not. */
  at?: number
}

export interface EventLog {
  log: (input: LogEventInput) => Promise<void>
  /** Newest first. Used by the diagnostics export in 设置. */
  list: (limit?: number) => Promise<AnalyticsEventRow[]>
  /**
   * Oldest first, only rows never sent to the ingest endpoint. The flush
   * path uploads these and then calls `markFlushed`.
   */
  listUnflushed: (limit?: number) => Promise<AnalyticsEventRow[]>
  /** Marks a batch as uploaded. Empty `ids` is a no-op. */
  markFlushed: (ids: readonly string[], at?: number) => Promise<void>
  /** Deletes events older than `cutoffMs`. Returns how many were removed. */
  prune: (cutoffMs: number) => Promise<number>
  clear: () => Promise<void>
  count: () => Promise<number>
}

const DEFAULT_LIST_LIMIT = 500
const DEFAULT_FLUSH_BATCH = 100

/**
 * Telemetry storage, kept separate from `LedgerRepository` on purpose: writes
 * here must not touch the oplog, and keeping the two behind different objects
 * makes an accidental `insert(oplog)` in this file obvious in review.
 */
export function createEventLog(db: AppDatabase): EventLog {
  return {
    async log(input) {
      await db.insert(event).values({
        id: createId(),
        name: input.name,
        ts: input.at ?? nowMs(),
        sessionId: input.sessionId,
        params: input.params ? JSON.stringify(input.params) : null,
        flushedAt: null,
      })
    },

    async list(limit = DEFAULT_LIST_LIMIT) {
      return db.select().from(event).orderBy(desc(event.ts)).limit(limit)
    },

    async listUnflushed(limit = DEFAULT_FLUSH_BATCH) {
      return db
        .select()
        .from(event)
        .where(isNull(event.flushedAt))
        .orderBy(asc(event.ts))
        .limit(limit)
    },

    async markFlushed(ids, at = nowMs()) {
      if (ids.length === 0) return
      await db
        .update(event)
        .set({ flushedAt: at })
        .where(and(inArray(event.id, [...ids]), isNull(event.flushedAt)))
    },

    async prune(cutoffMs) {
      // Counted rather than read from the driver's `changes`, which differs
      // between better-sqlite3 (tests) and expo-sqlite (device). Runs once a
      // day at startup, so the extra two queries do not matter.
      const before = await this.count()
      await db.delete(event).where(lt(event.ts, cutoffMs))
      return before - (await this.count())
    },

    async clear() {
      await db.delete(event)
    },

    async count() {
      const rows = await db.select({ total: sql<number>`count(*)` }).from(event)
      return rows[0]?.total ?? 0
    },
  }
}
