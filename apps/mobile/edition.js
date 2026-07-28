/**
 * Edition resolution, shared by `metro.config.js` and `app.config.js`
 * (ADR-004 §2–3). CommonJS because both load before ESM is available.
 *
 * `cn` is the default: an unset or mistyped variable must not silently produce
 * a build with chain code in it. Getting a stub-only Global build is a visible
 * bug; shipping chain symbols to a CN store listing is a compliance failure.
 */

const EDITIONS = ['cn', 'global']
const DEFAULT_EDITION = 'cn'

function resolveEdition(raw) {
  const value = (raw ?? '').trim().toLowerCase()
  if (value === '') return DEFAULT_EDITION
  if (!EDITIONS.includes(value))
    throw new Error(
      `EXPO_PUBLIC_EDITION 只能是 ${EDITIONS.join(' 或 ')}，收到「${raw}」`,
    )
  return value
}

module.exports = { EDITIONS, DEFAULT_EDITION, resolveEdition }
