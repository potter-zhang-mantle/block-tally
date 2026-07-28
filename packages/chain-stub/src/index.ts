import type { ChainModule, WatchAddress } from '@blocktally/chain-api'

/**
 * CN-build stand-in for `@blocktally/chain` (ADR-004).
 *
 * Substituted at resolve time by `metro.config.js`, so the real module and its
 * dependencies never enter the bundle. Unlike its counterpart, this file *does*
 * ship in the CN artifact CI scans, so it must stay free of chain vocabulary —
 * no RPC method names, no contract addresses, no library names.
 */
export const chainModule: ChainModule = {
  isEnabled: false,
  listWatchAddresses: (): readonly WatchAddress[] => [],
}

export type { ChainModule, WatchAddress } from '@blocktally/chain-api'
