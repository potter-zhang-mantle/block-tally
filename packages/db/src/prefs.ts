import { eq } from 'drizzle-orm'
import { createId } from './id'
import { settings } from './schema'
import type { AppDatabase } from './seed'

/**
 * Device-local preferences, stored in `settings.json`.
 *
 * These never enter the oplog: a synced `deviceId` would stop identifying a
 * device, and an opt-out is a per-device choice under PIPL, not ledger data.
 */
export interface DevicePrefs {
  /** TRD-01 §1: on by default, disclosed at first launch, off with one tap. */
  analyticsEnabled: boolean
  /** Random per-install id. Never a hardware identifier (IDFA/IMEI/MAC). */
  deviceId: string
  /**
   * When the first-launch disclosure was acknowledged. Null means it has not
   * been shown — PIPL requires telling the user before collecting, and an
   * on-by-default toggle only holds up if the disclosure actually ran.
   */
  noticeAckedAt: number | null
}

export interface PrefsStore {
  read: () => Promise<DevicePrefs>
  update: (patch: Partial<DevicePrefs>) => Promise<DevicePrefs>
}

function parseBlob(raw: string | null): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Record<string, unknown>
  } catch {
    // A truncated or hand-edited blob must not break app start.
    return {}
  }
}

export function createPrefsStore(db: AppDatabase): PrefsStore {
  async function readBlob(): Promise<Record<string, unknown>> {
    const rows = await db.select().from(settings).where(eq(settings.id, 1)).limit(1)
    const row = rows[0]
    if (!row) throw new Error('settings not seeded')
    return parseBlob(row.json)
  }

  async function writeBlob(blob: Record<string, unknown>): Promise<void> {
    await db.update(settings).set({ json: JSON.stringify(blob) }).where(eq(settings.id, 1))
  }

  /** Materializes defaults so a freshly installed app has a stable device id. */
  async function ensure(): Promise<{ blob: Record<string, unknown>; prefs: DevicePrefs }> {
    const blob = await readBlob()
    const prefs: DevicePrefs = {
      analyticsEnabled: typeof blob.analyticsEnabled === 'boolean' ? blob.analyticsEnabled : true,
      deviceId: typeof blob.deviceId === 'string' ? blob.deviceId : createId(),
      noticeAckedAt: typeof blob.noticeAckedAt === 'number' ? blob.noticeAckedAt : null,
    }

    const isMissing = blob.deviceId !== prefs.deviceId || blob.analyticsEnabled === undefined
    if (isMissing) {
      const next = { ...blob, ...prefs }
      await writeBlob(next)
      return { blob: next, prefs }
    }
    return { blob, prefs }
  }

  return {
    async read() {
      return (await ensure()).prefs
    },

    async update(patch) {
      const { blob, prefs } = await ensure()
      const next = { ...prefs, ...patch }
      await writeBlob({ ...blob, ...next })
      return next
    },
  }
}
