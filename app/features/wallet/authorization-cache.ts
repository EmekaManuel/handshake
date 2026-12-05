import AsyncStorage from '@react-native-async-storage/async-storage'
import { PublicKey } from '@solana/web3.js'
import type { MobileWalletProvider } from '@wallet-ui/react-native-web3js'
import type { ComponentProps } from 'react'

type Cache = NonNullable<ComponentProps<typeof MobileWalletProvider>['cache']>

const KEY = 'authorization-cache'

/**
 * Where Mobile Wallet Adapter's authorization is kept between launches.
 *
 * The library's own cache (wallet-ui 4.4.1) saves each account's `address` as a string but only turns
 * `publicKey` back into a PublicKey, so after a restart `account.address.toBase58()` crashes. This one
 * restores both.
 */
export const authorizationCache: Cache = {
  async get() {
    const saved = await AsyncStorage.getItem(KEY)
    if (!saved) return undefined
    try {
      return JSON.parse(saved, (key, value) =>
        (key === 'address' || key === 'publicKey') && typeof value === 'string' ? new PublicKey(value) : value,
      )
    } catch {
      return undefined // a damaged entry means connecting again, not crashing
    }
  },
  async set(value) {
    await AsyncStorage.setItem(KEY, JSON.stringify(value))
  },
  async clear() {
    await AsyncStorage.removeItem(KEY)
  },
}
