import { readFileSync } from 'node:fs'
import type { CoinDetail, CoinGecko, SearchCoin, TokenInfo } from '../src/types.js'

export const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'))

export const REAL_USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
export const FAKE_USDT = 'HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb'
export const LONG_TAIL = 'LongTa1LLongTa1LLongTa1LLongTa1LLongTa1LLong'

export const info = (over: Partial<TokenInfo> = {}): TokenInfo => ({
  address: LONG_TAIL,
  name: 'Some Coin',
  symbol: 'SOME',
  decimals: 6,
  coinId: null,
  mintAuthority: false,
  freezeAuthority: false,
  holders: 1000,
  gtVerified: false,
  ...over,
})

/** A CoinGecko fake that only knows what a test tells it. Unlisted things come back null / empty. */
export function fakeCg(data: {
  info?: Record<string, TokenInfo>
  coins?: Record<string, CoinDetail>
  search?: Record<string, SearchCoin[]>
}): Pick<CoinGecko, 'tokenInfo' | 'coinDetail' | 'search'> & { searches: string[] } {
  const searches: string[] = []
  return {
    searches,
    tokenInfo: async (m) => data.info?.[m] ?? null,
    coinDetail: async (id) => data.coins?.[id] ?? null,
    search: async (q) => {
      searches.push(q)
      return data.search?.[q] ?? []
    },
  }
}

/** A full CoinGecko client that answers null / empty to everything a test doesn't override. */
export function stubCg(over: Partial<CoinGecko> = {}): CoinGecko {
  return {
    simplePrice: async () => null,
    tokenPriceUsd: async () => null,
    tokenInfo: async () => null,
    topHolders: async () => null,
    tokenPools: async () => null,
    pool: async () => null,
    coinDetail: async () => null,
    search: async () => [],
    marketChart: async () => null,
    walletPnl: async () => null,
    walletTrades: async () => null,
    walletBalances: async () => null,
    ...over,
  }
}
