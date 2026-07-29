import { beforeEach, describe, expect, it } from 'vitest'
import { GET as healthGet } from '../app/api/health/route'
import { POST as telemetryPost } from '../app/api/telemetry/route'
import { authorizeTelemetryRequest } from './auth'
import { createRateLimiter, getTelemetryRateLimiter } from './rate-limit'
import { createMemoryTelemetryStore, getTelemetryStore, setTelemetryStore } from './store'

describe('MemoryTelemetryStore', () => {
  it('accepts new events and counts duplicates by id', async () => {
    const store = createMemoryTelemetryStore()
    const event = {
      id: 'e1',
      name: 'app_open',
      ts: 1,
      session_id: 's1',
      params: { cold: true },
    }

    expect(await store.ingest('d1', [event])).toEqual({ accepted: 1, duplicates: 0 })
    expect(await store.ingest('d1', [event])).toEqual({ accepted: 0, duplicates: 1 })
    expect(store.count()).toBe(1)
    expect(store.get('e1')?.deviceId).toBe('d1')
  })
})

describe('createRateLimiter', () => {
  it('allows up to maxRequests then rejects', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 })
    expect(limiter.allow('d')).toBe(true)
    expect(limiter.allow('d')).toBe(true)
    expect(limiter.allow('d')).toBe(false)
  })
})

describe('authorizeTelemetryRequest', () => {
  const original = process.env.TELEMETRY_INGEST_TOKEN

  beforeEach(() => {
    if (original === undefined) delete process.env.TELEMETRY_INGEST_TOKEN
    else process.env.TELEMETRY_INGEST_TOKEN = original
  })

  it('allows everything when the token is unset', () => {
    delete process.env.TELEMETRY_INGEST_TOKEN
    expect(authorizeTelemetryRequest(new Request('http://localhost'))).toBe(true)
  })

  it('requires a matching bearer token when configured', () => {
    process.env.TELEMETRY_INGEST_TOKEN = 'secret'
    expect(authorizeTelemetryRequest(new Request('http://localhost'))).toBe(false)
    expect(
      authorizeTelemetryRequest(
        new Request('http://localhost', {
          headers: { authorization: 'Bearer wrong' },
        }),
      ),
    ).toBe(false)
    expect(
      authorizeTelemetryRequest(
        new Request('http://localhost', {
          headers: { authorization: 'Bearer secret' },
        }),
      ),
    ).toBe(true)
  })
})

describe('POST /api/telemetry', () => {
  beforeEach(() => {
    delete process.env.TELEMETRY_INGEST_TOKEN
    setTelemetryStore(createMemoryTelemetryStore())
    getTelemetryRateLimiter().reset()
  })

  function post(body: unknown, headers?: HeadersInit) {
    return telemetryPost(
      new Request('http://localhost/api/telemetry', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      }),
    )
  }

  it('stores a valid batch and strips unknown params', async () => {
    const res = await post({
      device_id: 'device-1',
      events: [
        {
          id: 'evt-1',
          name: 'txn_saved',
          ts: 1_700_000_000_000,
          session_id: 'sess-1',
          params: { amount_bucket: 'lt10', merchant: '星巴克' },
        },
      ],
    })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ accepted: 1, duplicates: 0 })
    expect(getTelemetryStore().get('evt-1')?.event.params).toEqual({
      amount_bucket: 'lt10',
    })
  })

  it('counts duplicate ids on retry', async () => {
    const body = {
      device_id: 'device-1',
      events: [{ id: 'evt-1', name: 'app_open', ts: 1, session_id: 's' }],
    }
    expect((await post(body)).status).toBe(200)
    const res = await post(body)
    expect(await res.json()).toEqual({ accepted: 0, duplicates: 1 })
  })

  it('rejects an invalid body with 400', async () => {
    const res = await post({ device_id: 'd', events: [] })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'events must not be empty' })
  })

  it('rejects invalid json with 400', async () => {
    const res = await telemetryPost(
      new Request('http://localhost/api/telemetry', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{',
      }),
    )
    expect(res.status).toBe(400)
  })

  it('rejects unauthorized requests when a token is set', async () => {
    process.env.TELEMETRY_INGEST_TOKEN = 'secret'
    const res = await post({
      device_id: 'd',
      events: [{ id: 'e', name: 'app_open', ts: 1, session_id: 's' }],
    })
    expect(res.status).toBe(401)
  })
})

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await healthGet()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, service: 'blocktally-sync' })
  })
})
