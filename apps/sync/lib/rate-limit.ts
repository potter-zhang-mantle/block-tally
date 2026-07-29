/**
 * Per-device sliding window. Enough to stop accidental loops / naive scrapers
 * in local and early ingest; production will move this to Vercel Firewall /
 * Redis when Neon lands.
 */
export interface RateLimiter {
  /** Returns true when the request is allowed. */
  allow: (key: string) => boolean
  reset: () => void
}

export function createRateLimiter(options: {
  windowMs: number
  maxRequests: number
}): RateLimiter {
  const hits = new Map<string, number[]>()

  return {
    allow(key) {
      const now = Date.now()
      const windowStart = now - options.windowMs
      const recent = (hits.get(key) ?? []).filter((ts) => ts > windowStart)
      if (recent.length >= options.maxRequests) {
        hits.set(key, recent)
        return false
      }
      recent.push(now)
      hits.set(key, recent)
      return true
    },

    reset() {
      hits.clear()
    },
  }
}

const limiter = createRateLimiter({
  // 60 batches / minute / device is far above real flush cadence (app open +
  // foreground) and still stops a tight loop from filling memory.
  windowMs: 60_000,
  maxRequests: 60,
})

export function getTelemetryRateLimiter(): RateLimiter {
  return limiter
}
