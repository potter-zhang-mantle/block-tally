/**
 * The contract both `@blocktally/chain` and `@blocktally/chain-stub` implement
 * (ADR-004). Types only — this package emits no runtime code, so importing it
 * from either side never pulls chain logic into a CN build.
 *
 * Any change here must be made on both implementations; `pnpm typecheck` is
 * what enforces that.
 */

export type ChainId = 'ethereum' | 'base' | 'arbitrum'

export interface WatchAddress {
  id: string
  chainId: ChainId
  address: string
  label: string | null
  createdAt: number
}

export interface ChainModule {
  /** False in the CN build. UI must branch on this, never on the edition. */
  readonly isEnabled: boolean
  listWatchAddresses: () => readonly WatchAddress[]
}
