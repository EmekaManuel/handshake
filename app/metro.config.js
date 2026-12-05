const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

// Anchor's browser build still has require('fs') inside NodeWallet.local(), which a phone never calls.
// Stub it for that package only.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'fs' && context.originModulePath.includes(path.join('@anchor-lang', 'core'))) {
    return { type: 'empty' }
  }
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
