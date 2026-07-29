import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '@/lib/db'

type LoggedEvent = { name: string; sessionId: string; params?: Record<string, unknown> }

/** In-memory stand-ins for the two db-backed services the facade needs. */
function makeServices(overrides: { analyticsEnabled?: boolean; noticeAckedAt?: number | null } = {}) {
  const logged: LoggedEvent[] = []
  let prefs = {
    analyticsEnabled: overrides.analyticsEnabled ?? true,
    deviceId: 'device-1',
    // `??` would swallow an explicit null, which is the first-launch case.
    noticeAckedAt:
      'noticeAckedAt' in overrides ? overrides.noticeAckedAt! : 1_700_000_000_000,
  }
  const pruned: number[] = []

  const services = {
    repository: {} as AppServices['repository'],
    events: {
      log: vi.fn(async (input: LoggedEvent) => {
        logged.push(input)
      }),
      list: vi.fn(async () => []),
      listUnflushed: vi.fn(async () => []),
      markFlushed: vi.fn(async () => {}),
      prune: vi.fn(async (cutoffMs: number) => {
        pruned.push(cutoffMs)
        return 0
      }),
      clear: vi.fn(async () => {
        logged.length = 0
      }),
      count: vi.fn(async () => logged.length),
    },
    prefs: {
      read: vi.fn(async () => prefs),
      update: vi.fn(async (patch: Partial<typeof prefs>) => {
        prefs = { ...prefs, ...patch }
        return prefs
      }),
    },
  } as unknown as AppServices

  return { services, logged, pruned, readPrefs: () => prefs }
}

/** Fresh module per test — the facade holds state in module scope. */
async function loadAnalytics() {
  vi.resetModules()
  return import('./analytics')
}

describe('buildTxnParams', () => {
  const base = {
    amountMinor: 2350,
    kind: 'expense',
    source: 'manual',
    category: { slug: 'food.dining', isSystem: 1 },
    hasNote: true,
    durationMs: 4200,
  }

  it('reports a bucket, never the raw amount', async () => {
    const { buildTxnParams } = await loadAnalytics()

    const params = buildTxnParams(base)

    expect(params.amount_bucket).toBe('10to50')
    expect(JSON.stringify(params)).not.toContain('2350')
  })

  it('reduces the note to a boolean', async () => {
    const { buildTxnParams } = await loadAnalytics()

    expect(buildTxnParams(base).has_note).toBe(true)
    expect(buildTxnParams({ ...base, hasNote: false }).has_note).toBe(false)
  })

  it('masks a user-defined category name', async () => {
    const { buildTxnParams } = await loadAnalytics()

    const params = buildTxnParams({
      ...base,
      category: { slug: '给某某的钱', isSystem: 0 },
    })

    expect(params.category).toBe('custom')
    expect(JSON.stringify(params)).not.toContain('给某某')
  })

  it('keeps system category slugs, which are a fixed vocabulary', async () => {
    const { buildTxnParams } = await loadAnalytics()

    expect(buildTxnParams(base).category).toBe('food.dining')
  })

  it('omits duration when it was not measured', async () => {
    const { buildTxnParams } = await loadAnalytics()

    expect(buildTxnParams({ ...base, durationMs: null })).not.toHaveProperty('duration_ms')
    expect(buildTxnParams(base).duration_ms).toBe(4200)
  })
})

describe('track', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('does nothing before init instead of throwing', async () => {
    const { track, EVENTS } = await loadAnalytics()

    expect(() => track(EVENTS.appOpen)).not.toThrow()
  })

  it('records events once analytics is on', async () => {
    const { services, logged } = makeServices({ analyticsEnabled: true })
    const { initAnalytics, track, EVENTS } = await loadAnalytics()
    await initAnalytics(services)

    track(EVENTS.appOpen, { cold: true })
    await vi.waitFor(() => expect(logged).toHaveLength(1))

    expect(logged[0]!.name).toBe('app_open')
    expect(logged[0]!.params).toEqual({ cold: true })
  })

  it('tags every event with one session id', async () => {
    const { services, logged } = makeServices()
    const { initAnalytics, track, EVENTS } = await loadAnalytics()
    await initAnalytics(services)

    track(EVENTS.appOpen)
    track(EVENTS.txnSaved)
    await vi.waitFor(() => expect(logged).toHaveLength(2))

    expect(logged[0]!.sessionId).toBe(logged[1]!.sessionId)
    expect(logged[0]!.sessionId).toBeTruthy()
  })

  it('records nothing while the user has opted out', async () => {
    const { services, logged } = makeServices({ analyticsEnabled: false })
    const { initAnalytics, track, EVENTS } = await loadAnalytics()
    await initAnalytics(services)

    track(EVENTS.appOpen)
    track(EVENTS.txnSaved, { kind: 'expense' })

    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(logged).toHaveLength(0)
  })

  it('swallows a storage failure rather than surfacing it to the caller', async () => {
    const { services } = makeServices()
    vi.spyOn(services.events, 'log').mockRejectedValue(new Error('disk full'))
    const { initAnalytics, track, EVENTS } = await loadAnalytics()
    await initAnalytics(services)

    expect(() => track(EVENTS.appOpen)).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 10))
  })
})

describe('initAnalytics', () => {
  it('prunes past the 90-day retention window', async () => {
    const { services, pruned } = makeServices({ analyticsEnabled: true })
    const { initAnalytics } = await loadAnalytics()

    await initAnalytics(services)
    await vi.waitFor(() => expect(pruned).toHaveLength(1))

    const ageDays = (Date.now() - pruned[0]!) / 86_400_000
    expect(ageDays).toBeCloseTo(90, 1)
  })

  it('does not prune when the user has opted out', async () => {
    const { services, pruned } = makeServices({ analyticsEnabled: false })
    const { initAnalytics } = await loadAnalytics()

    await initAnalytics(services)

    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(pruned).toHaveLength(0)
  })

  it('leaves analytics off when prefs cannot be read', async () => {
    // Failing open would collect data the user may have opted out of.
    const { services } = makeServices()
    vi.spyOn(services.prefs, 'read').mockRejectedValue(new Error('db locked'))
    const { initAnalytics, isAnalyticsEnabled } = await loadAnalytics()

    await initAnalytics(services)

    expect(isAnalyticsEnabled()).toBe(false)
  })

  it('flags a first launch as needing the disclosure', async () => {
    const { services } = makeServices({ noticeAckedAt: null })
    const { initAnalytics, needsAnalyticsNotice } = await loadAnalytics()

    await initAnalytics(services)

    expect(needsAnalyticsNotice()).toBe(true)
  })

  it('does not re-show the disclosure once acknowledged', async () => {
    const { services } = makeServices({ noticeAckedAt: 1_700_000_000_000 })
    const { initAnalytics, needsAnalyticsNotice } = await loadAnalytics()

    await initAnalytics(services)

    expect(needsAnalyticsNotice()).toBe(false)
  })
})

describe('setAnalyticsEnabled', () => {
  it('wipes collected events when switching off', async () => {
    // An opt-out that leaves the old rows on disk is not an opt-out.
    const { services, logged } = makeServices({ analyticsEnabled: true })
    const { initAnalytics, track, setAnalyticsEnabled, EVENTS } = await loadAnalytics()
    await initAnalytics(services)
    track(EVENTS.appOpen)
    await vi.waitFor(() => expect(logged).toHaveLength(1))

    await setAnalyticsEnabled(false)

    expect(logged).toHaveLength(0)
    expect(services.events.clear).toHaveBeenCalled()
  })

  it('stops recording after switching off', async () => {
    const { services, logged } = makeServices({ analyticsEnabled: true })
    const { initAnalytics, track, setAnalyticsEnabled, EVENTS } = await loadAnalytics()
    await initAnalytics(services)

    await setAnalyticsEnabled(false)
    track(EVENTS.appOpen)

    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(logged).toHaveLength(0)
  })

  it('persists the choice', async () => {
    const { services, readPrefs } = makeServices({ analyticsEnabled: true })
    const { initAnalytics, setAnalyticsEnabled, isAnalyticsEnabled } = await loadAnalytics()
    await initAnalytics(services)

    await setAnalyticsEnabled(false)

    expect(readPrefs().analyticsEnabled).toBe(false)
    expect(isAnalyticsEnabled()).toBe(false)
  })

  it('resumes recording when switched back on', async () => {
    const { services, logged } = makeServices({ analyticsEnabled: false })
    const { initAnalytics, track, setAnalyticsEnabled, EVENTS } = await loadAnalytics()
    await initAnalytics(services)

    await setAnalyticsEnabled(true)
    track(EVENTS.txnSaved)

    await vi.waitFor(() => expect(logged.length).toBeGreaterThanOrEqual(1))
    expect(logged.some((event) => event.name === 'txn_saved')).toBe(true)
  })

  it('throws instead of silently no-opping before init', async () => {
    const { setAnalyticsEnabled } = await loadAnalytics()

    await expect(setAnalyticsEnabled(false)).rejects.toThrow(/初始化/)
  })
})

describe('acknowledgeAnalyticsNotice', () => {
  it('persists the acknowledgement so it shows once', async () => {
    const { services, readPrefs } = makeServices({ noticeAckedAt: null })
    const { initAnalytics, acknowledgeAnalyticsNotice, needsAnalyticsNotice } =
      await loadAnalytics()
    await initAnalytics(services)

    await acknowledgeAnalyticsNotice()

    expect(needsAnalyticsNotice()).toBe(false)
    expect(readPrefs().noticeAckedAt).toBeTypeOf('number')
  })
})
