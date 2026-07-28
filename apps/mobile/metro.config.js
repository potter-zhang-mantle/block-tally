const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')
const { resolveEdition } = require('./edition')

const projectRoot = __dirname
const monorepoRoot = path.resolve(projectRoot, '../..')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [monorepoRoot]
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
]
config.resolver.disableHierarchicalLookup = true

// expo-sqlite web: treat .wasm as asset (required by wa-sqlite)
if (!config.resolver.assetExts.includes('wasm'))
  config.resolver.assetExts.push('wasm')
config.resolver.sourceExts = config.resolver.sourceExts.filter((ext) => ext !== 'wasm')

const CHAIN_PACKAGE = '@blocktally/chain'
const CHAIN_STUB_PACKAGE = '@blocktally/chain-stub'
const edition = resolveEdition(process.env.EXPO_PUBLIC_EDITION)

/**
 * ADR-004 §2 — build-time substitution.
 *
 * In the CN edition `@blocktally/chain` resolves to the stub, so the real
 * module and its transitive dependencies never enter the bundle. This is the
 * hard guarantee the split relies on; tree-shaking is best-effort and would
 * not satisfy 过审.
 *
 * App code must always import `@blocktally/chain` — importing the stub
 * directly makes the Global build ship a permanently-disabled module, which
 * `pnpm check:edition` fails on.
 */
if (edition === 'cn') {
  const upstream = config.resolver.resolveRequest
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const resolve = upstream ?? context.resolveRequest
    if (moduleName === CHAIN_PACKAGE || moduleName.startsWith(`${CHAIN_PACKAGE}/`))
      return resolve(context, CHAIN_STUB_PACKAGE, platform)
    return resolve(context, moduleName, platform)
  }
}

module.exports = config
