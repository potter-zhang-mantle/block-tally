import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppServices } from '@/lib/db'

type Row = {
  id: string
  name: string
  ts: number
  sessionId: string
  params: string | null
  flushedAt: number | null
}

function makeFlushServices(rows: Row[]) {
  const flushed: string[][] = []
  const prefs = {
    analyticsEnabled: true,
    deviceId: 'device-1',
    noticeAckedAt: 1,
  }

  const events = {
    log: vi.fn(),
    list: vi.fn(async () => rows),
    listUnflushed: vi.fn(async () => rows.filter((row) => row.flushedAt === null)),
    markFlushed: vi.fn(async (ids: readonly string[]) => {
      flushed.push([...ids])
      for (const row of rows) {
        if (ids.includes(row.id)) row.flushedAt = Date.now()
      }
    }),
    prune: vi.fn(),
    clear: vi.fn(),
    count: vi.fn(async () => rows.length),
  }

  return {
    events: events as unknown as AppServices['events'],
    prefs: {
      read: vi.fn(async () => prefs),
      update: vi.fn(async (patch: Partial<typeof prefs>) => {
        Object.assign(prefs, patch)
        return prefs
      }),
    } as unknown as AppServices['prefs'],
    flushed,
  }
}

async function loadFlush() {
  vi.resetModules()
  return import('./telemetry-flush')
}

describe('flushPendingEvents', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
    delete process.env.EXPO_PUBLIC_SYNC_URL
    delete process.env.EXPO_PUBLIC_TELEMETRY_TOKEN
  })

  it('does nothing when EXPO_PUBLIC_SYNC_URL is unset', async () => {
    const { bindFlushContext, flushPendingEvents } = await loadFlush()
    const fetchImpl = vi.fn()
    const { events, prefs } = makeFlushServices([
      {
        id: 'e1',
        name: 'app_open',
        ts: 1,
        sessionId: 's',
        params: null,
        flushedAt: null,
      },
    ])

    bindFlushContext({ events, prefs, enabled: true })
    await flushPendingEvents({ fetchImpl: fetchImpl as unknown as typeof fetch })

    expect(fetchImpl).not.toHaveBeenCalled()
    expect(events.markFlushed).not.toHaveBeenCalled()
  })

  it('posts a sanitized batch and marks flushed on success', async () => {
    const { bindFlushContext, flushPendingEvents } = await loadFlush()
    let captured: { url: string; body: string; headers: HeadersInit | undefined } | null = null
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      captured = {
        url: String(input),
        body: String(init?.body ?? ''),
        headers: init?.headers,
      }
      return new Response(JSON.stringify({ accepted: 1, duplicates: 0 }), { status: 200 })
    }) as typeof fetch
    const { events, prefs, flushed } = makeFlushServices([
      {
        id: 'e1',
        name: 'txn_saved',
        ts: 10,
        sessionId: 's1',
        params: JSON.stringify({ amount_bucket: 'lt10', merchant: '星巴克' }),
        flushedAt: null,
      },
    ])

    bindFlushContext({ events, prefs, enabled: true })
    await flushPendingEvents({
      baseUrl: 'http://localhost:3000',
      fetchImpl,
    })

    expect(captured).not.toBeNull()
    expect(captured!.url).toBe('http://localhost:3000/api/telemetry')
    expect(JSON.parse(captured!.body)).toEqual({
      device_id: 'device-1',
      events: [
        {
          id: 'e1',
          name: 'txn_saved',
          ts: 10,
          session_id: 's1',
          params: { amount_bucket: 'lt10' },
        },
      ],
    })
    expect(flushed).toEqual([['e1']])
  })

  it('leaves the queue untouched when the server errors', async () => {
    const { bindFlushContext, flushPendingEvents } = await loadFlush()
    const fetchImpl = (async () => new Response('nope', { status: 500 })) as typeof fetch
    const { events, prefs } = makeFlushServices([
      {
        id: 'e1',
        name: 'app_open',
        ts: 1,
        sessionId: 's',
        params: null,
        flushedAt: null,
      },
    ])

    bindFlushContext({ events, prefs, enabled: true })
    await flushPendingEvents({
      baseUrl: 'http://localhost:3000',
      fetchImpl,
    })

    expect(events.markFlushed).not.toHaveBeenCalled()
  })

  it('skips flush when analytics is disabled', async () => {
    const { bindFlushContext, flushPendingEvents } = await loadFlush()
    const fetchImpl = vi.fn() as unknown as typeof fetch
    const { events, prefs } = makeFlushServices([
      {
        id: 'e1',
        name: 'app_open',
        ts: 1,
        sessionId: 's',
        params: null,
        flushedAt: null,
      },
    ])

    bindFlushContext({ events, prefs, enabled: false })
    await flushPendingEvents({
      baseUrl: 'http://localhost:3000',
      fetchImpl,
    })

    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('sends a bearer token when EXPO_PUBLIC_TELEMETRY_TOKEN is set', async () => {
    process.env.EXPO_PUBLIC_TELEMETRY_TOKEN = 'secret'
    const { bindFlushContext, flushPendingEvents } = await loadFlush()
    let auth: string | null = null
    const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string> | undefined
      auth = headers?.authorization ?? null
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    const { events, prefs } = makeFlushServices([
      {
        id: 'e1',
        name: 'app_open',
        ts: 1,
        sessionId: 's',
        params: null,
        flushedAt: null,
      },
    ])

    bindFlushContext({ events, prefs, enabled: true })
    await flushPendingEvents({
      baseUrl: 'http://localhost:3000',
      fetchImpl,
    })

    expect(auth).toBe('Bearer secret')
  })

  it('scheduleFlush is a no-op without EXPO_PUBLIC_SYNC_URL', async () => {
    const { bindFlushContext, scheduleFlush } = await loadFlush()
    const { events, prefs } = makeFlushServices([])
    bindFlushContext({ events, prefs, enabled: true })
    // Must not leave a dangling timer that keeps vitest alive.
    scheduleFlush()
  })
})
