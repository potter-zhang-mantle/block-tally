import type { AppServices } from '@/lib/db'
import {
  bindFlushContext,
  flushPendingEvents,
  scheduleFlush,
  setFlushEnabled,
} from '@/lib/telemetry-flush'
import { bucketAmount, categoryLabel } from '@blocktally/core'
import { createId } from '@blocktally/db'

/**
 * Telemetry facade (TRD-01 §1).
 *
 * Three rules this module exists to enforce:
 *  1. Nothing is recorded while the user has analytics off.
 *  2. Only coarse parameters ever reach `events.log` — see `buildTxnParams`.
 *  3. A telemetry failure never surfaces to the user or blocks a write.
 */

const RETENTION_DAYS = 90
const MS_PER_DAY = 86_400_000

export const EVENTS = {
  appOpen: 'app_open',
  /** Timing start for the 记账时长 median. */
  addOpen: 'add_open',
  txnSaved: 'txn_saved',
  txnUndo: 'txn_undo',
  txnDeleted: 'txn_deleted',
  budgetSet: 'budget_set',
  reportViewed: 'report_viewed',
  exportDone: 'export_done',
  analyticsEnabled: 'analytics_enabled',
} as const

export type EventName = (typeof EVENTS)[keyof typeof EVENTS]

/** How the 记账 modal was reached. Cold starts include app boot time. */
export type AddEntry = 'fab' | 'tab' | 'cold_start'

type EventParams = Record<string, string | number | boolean>

let log: AppServices['events'] | null = null
let prefs: AppServices['prefs'] | null = null
let isEnabled = false
let needsNotice = false
const sessionId = createId()

export { flushPendingEvents } from '@/lib/telemetry-flush'

function reportFailure(scope: string, error: unknown): void {
  // Telemetry must never interrupt the user; surface it in dev only.
  if (__DEV__) console.warn(`[analytics] ${scope} failed`, error)
}

/**
 * Wires up the facade and drops events past the retention window. Safe to call
 * once at app start; failures leave analytics disabled rather than throwing.
 */
export async function initAnalytics(services: AppServices): Promise<void> {
  try {
    log = services.events
    prefs = services.prefs
    const stored = await services.prefs.read()
    isEnabled = stored.analyticsEnabled
    needsNotice = stored.noticeAckedAt === null
    bindFlushContext({ events: services.events, prefs: services.prefs, enabled: isEnabled })

    // Fire-and-forget: retention cleanup and flush must not sit on the startup path.
    if (isEnabled) {
      services.events
        .prune(Date.now() - RETENTION_DAYS * MS_PER_DAY)
        .catch((error: unknown) => reportFailure('prune', error))
      void flushPendingEvents()
    }
  } catch (error) {
    isEnabled = false
    reportFailure('init', error)
  }
}

/** True until the first-launch disclosure has been shown and acknowledged. */
export function needsAnalyticsNotice(): boolean {
  return needsNotice
}

export async function acknowledgeAnalyticsNotice(): Promise<void> {
  if (!prefs) return
  needsNotice = false
  await prefs.update({ noticeAckedAt: Date.now() })
}

/** Fire-and-forget. Returns immediately; never rejects. */
export function track(name: EventName, params?: EventParams): void {
  if (!isEnabled || !log) return

  log
    .log({ name, sessionId, params })
    .then(() => scheduleFlush())
    .catch((error: unknown) => reportFailure(`log:${name}`, error))
}

export function isAnalyticsEnabled(): boolean {
  return isEnabled
}

/**
 * Opting out also wipes what was already collected — an opt-out that leaves the
 * old rows on disk is not an opt-out.
 */
export async function setAnalyticsEnabled(enabled: boolean): Promise<void> {
  // Throw rather than no-op: silently failing here would leave the toggle
  // showing a state that was never persisted.
  if (!prefs || !log) throw new Error('analytics 尚未初始化')

  await prefs.update({ analyticsEnabled: enabled })
  isEnabled = enabled
  setFlushEnabled(enabled)

  if (!enabled) {
    await log.clear()
    return
  }
  track(EVENTS.analyticsEnabled)
  void flushPendingEvents()
}

export interface TxnEventInput {
  amountMinor: number
  kind: string
  source: string
  category: { slug: string; isSystem: number } | null
  hasNote: boolean
  durationMs: number | null
}

/**
 * The privacy boundary for 记账 events: amounts collapse to a bucket, custom
 * category names collapse to `custom`, and the note is reduced to a boolean.
 * Merchant and note text are not accepted by this function at all.
 */
export function buildTxnParams(input: TxnEventInput): EventParams {
  const params: EventParams = {
    amount_bucket: bucketAmount(input.amountMinor),
    kind: input.kind,
    source: input.source,
    category: categoryLabel(input.category),
    has_note: input.hasNote,
  }
  if (input.durationMs !== null) params.duration_ms = input.durationMs
  return params
}
