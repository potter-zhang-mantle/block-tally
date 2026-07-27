const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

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

module.exports = config
