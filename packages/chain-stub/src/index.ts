export interface ChainModule {
  isEnabled: boolean
  listWatchAddresses: () => never[]
}

export const chainModule: ChainModule = {
  isEnabled: false,
  listWatchAddresses: () => [],
}
