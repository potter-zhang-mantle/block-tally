const { resolveEdition } = require('./edition')

/**
 * Per-edition app identity (ADR-004 §3).
 *
 * The two editions are separate store listings with separate bundle ids, not
 * one app with a flag — CN and Global must be installable side by side and
 * reviewable independently.
 *
 * Static values stay in `app.json`; this file only overrides what differs.
 */
const IDENTITY = {
  cn: {
    name: '块账',
    slug: 'blocktally',
    scheme: 'blocktally',
    bundleId: 'com.blocktally.cn',
  },
  global: {
    name: 'BlockTally',
    slug: 'blocktally',
    scheme: 'blocktally',
    bundleId: 'app.blocktally.global',
  },
}

module.exports = ({ config }) => {
  const edition = resolveEdition(process.env.EXPO_PUBLIC_EDITION)
  const identity = IDENTITY[edition]

  return {
    ...config,
    name: identity.name,
    slug: identity.slug,
    scheme: identity.scheme,
    ios: { ...config.ios, bundleIdentifier: identity.bundleId },
    android: { ...config.android, package: identity.bundleId },
    extra: { ...config.extra, edition },
  }
}
