import { SYSTEM_CATEGORIES } from '@blocktally/core'
import { eq } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { createId, nowMs } from './id'
import { account, category, settings, schema } from './schema'

/** Better-sqlite3 in tests; Expo drizzle instance is structurally compatible. */
export type AppDatabase = BetterSQLite3Database<typeof schema>

export async function seedIfEmpty(db: AppDatabase): Promise<void> {
  const existing = await db.select().from(settings).where(eq(settings.id, 1)).limit(1)
  if (existing.length > 0) return

  const ts = nowMs()
  await db.insert(settings).values({
    id: 1,
    baseCurrency: 'CNY',
    startDay: 1,
    edition: 'cn',
    json: null,
  })

  await db.insert(account).values({
    id: createId(),
    name: '现金',
    type: 'cash',
    currency: 'CNY',
    icon: '💵',
    sortOrder: 0,
    archivedAt: null,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  })

  for (const seed of SYSTEM_CATEGORIES) {
    await db.insert(category).values({
      id: createId(),
      parentId: null,
      name: seed.nameZh,
      kind: seed.kind,
      slug: seed.slug,
      icon: seed.icon,
      isSystem: 1,
      hiddenAt: null,
      sortOrder: seed.sortOrder,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    })
  }
}
