import type { ChainModule, WatchAddress } from '@blocktally/chain-api'

/**
 * Real chain module — Global edition only.
 *
 * A CN build must never contain this file. `metro.config.js` resolves
 * `@blocktally/chain` to `@blocktally/chain-stub` when
 * `EXPO_PUBLIC_EDITION=cn`, and `scripts/scan-bundle.mjs` fails CI if any of
 * the symbols below reach a CN artifact.
 *
 * Phase 0 ships the wiring, not the feature: watch-address import and activity
 * fetching arrive in Phase 1 (TRD-02). The RPC method names are already here
 * because they are what the CN scan asserts the absence of.
 */

/** JSON-RPC methods the Phase 1 watch-address importer will call. */
export const RPC_METHODS = ['eth_getLogs', 'eth_getBalance', 'eth_call'] as const

export const SUPPORTED_CHAINS = ['ethereum', 'base', 'arbitrum'] as const

export const chainModule: ChainModule = {
  isEnabled: true,
  listWatchAddresses: (): readonly WatchAddress[] => [],
}

export type { ChainModule, WatchAddress } from '@blocktally/chain-api'
