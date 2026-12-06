import { CACHE_TTL_MS, COINGECKO_BASE_URL } from './constants.js'
import type {
  ChartPoint,
  CoinDetail,
  CoinGecko,
  Holder,
  Pool,
  SearchCoin,
  TokenInfo,
  WalletBalances,
  WalletHolding,
  WalletPnl,
  WalletTrades,
} from './types.js'

/** An upstream problem. The message is safe to show to clients (it never contains the key). */
export class CgError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

// ---------------------------------------------------------------------------
// Parsers: raw CoinGecko JSON -> our types. Exported so tests can feed them real recorded responses.
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : null
}

/** CoinGecko reports authorities as the strings "yes" / "no" / "unknown", or null. */
const authority = (v: unknown): boolean | null => (v === 'yes' ? true : v === 'no' ? false : null)

export function parseTokenInfo(raw: Raw): TokenInfo | null {
  const a = raw?.data?.attributes
  if (!a) return null
  return {
    address: String(a.address),
    name: String(a.name ?? ''),
    symbol: String(a.symbol ?? ''),
    decimals: num(a.decimals),
    coinId: typeof a.coingecko_coin_id === 'string' && a.coingecko_coin_id ? a.coingecko_coin_id : null,
    mintAuthority: authority(a.mint_authority),
    freezeAuthority: authority(a.freeze_authority),
    holders: num(a.holders?.count),
    gtVerified: a.gt_verified === true,
  }
}

export function parseHolders(raw: Raw): Holder[] | null {
  const list = raw?.data?.attributes?.holders
  if (!Array.isArray(list)) return null
  return list.flatMap((h: Raw): Holder[] => {
    const percentage = num(h?.percentage)
    const amount = num(h?.amount)
    const label = typeof h?.label === 'string' ? h.label : null
    return percentage === null || amount === null ? [] : [{ address: String(h.address), percentage, amount, label }]
  })
}

function toPool(p: Raw): Pool {
  const a = p?.attributes ?? {}
  return {
    address: String(a.address ?? ''),
    name: String(a.name ?? ''),
    reserveUsd: num(a.reserve_in_usd) ?? 0,
    createdAt: typeof a.pool_created_at === 'string' ? a.pool_created_at : null,
    h1Buys: num(a.transactions?.h1?.buys) ?? 0,
    h1Sells: num(a.transactions?.h1?.sells) ?? 0,
  }
}

/** Pools come back ranked by CoinGecko (volume and liquidity), so index 0 is the "top pool". */
export function parsePools(raw: Raw): Pool[] | null {
  return Array.isArray(raw?.data) ? raw.data.map(toPool) : null
}

/** A single pool. Null when the reading has no reserve figure, so it can't be mistaken for an empty pool. */
export function parsePool(raw: Raw): Pool | null {
  return num(raw?.data?.attributes?.reserve_in_usd) === null ? null : toPool(raw.data)
}

export function parseWalletPnl(raw: Raw): WalletPnl | null {
  const a = raw?.data?.attributes
  const totalTokens = num(a?.total_tokens)
  if (totalTokens === null || !Array.isArray(a.token_stats)) return null
  const sum = (key: string): number => a.token_stats.reduce((n: number, t: Raw) => n + (num(t?.[key]) ?? 0), 0)
  return {
    totalTokens,
    countedTokens: a.token_stats.length,
    buys: sum('total_buy_count'),
    sells: sum('total_sell_count'),
    realizedPnlUsd: num(a.total_realized_pnl_usd),
  }
}

export function parseWalletTrades(raw: Raw): WalletTrades | null {
  if (!Array.isArray(raw?.data)) return null
  const times: string[] = raw.data.flatMap((t: Raw) => {
    const at = t?.attributes?.block_timestamp
    return typeof at === 'string' && Number.isFinite(Date.parse(at)) ? [at] : []
  })
  const oldest = times.reduce<string | null>((min, t) => (min === null || Date.parse(t) < Date.parse(min) ? t : min), null)
  return { oldest, more: typeof raw.meta?.next_cursor === 'string' }
}

export function parseWalletBalances(raw: Raw): WalletBalances | null {
  const a = raw?.data?.attributes
  const totalUsd = num(a?.total_value_usd)
  if (totalUsd === null || !Array.isArray(a.balances)) return null
  return {
    totalUsd,
    holdings: a.balances.flatMap((b: Raw): WalletHolding[] => {
      const valueUsd = num(b?.value_usd)
      return valueUsd === null
        ? [] // no price, so it has no share of the wallet's value
        : [
            {
              mint: String(b.address),
              symbol: String(b.symbol ?? ''),
              native: b.token_type === 'native',
              valueUsd,
              name: String(b.name ?? ''),
              ...(num(b.balance) !== null && { balance: num(b.balance)! }),
              ...(num(b.price_usd) !== null && { priceUsd: num(b.price_usd)! }),
            },
          ]
    }),
  }
}

export function parseCoinDetail(raw: Raw): CoinDetail | null {
  if (!raw?.id) return null
  const fromPlatforms = raw.platforms?.solana
  const fromDetail = raw.detail_platforms?.solana?.contract_address
  const mint = [fromPlatforms, fromDetail].find((x) => typeof x === 'string' && x.length > 0)
  return { id: String(raw.id), name: String(raw.name ?? ''), symbol: String(raw.symbol ?? ''), solanaMint: mint ?? null }
}

export function parseSearch(raw: Raw): SearchCoin[] {
  if (!Array.isArray(raw?.coins)) return []
  return raw.coins.map((c: Raw): SearchCoin => ({
    id: String(c.id),
    name: String(c.name ?? ''),
    symbol: String(c.symbol ?? ''),
    marketCapRank: num(c.market_cap_rank),
  }))
}

export function parseChart(raw: Raw): ChartPoint[] | null {
  if (!Array.isArray(raw?.prices)) return null
  return raw.prices.flatMap((p: Raw): ChartPoint[] => {
    const t = num(p?.[0])
    const price = num(p?.[1])
    return t === null || price === null ? [] : [{ t, price }]
  })
}

export function parseTokenPrice(raw: Raw, mint: string): number | null {
  return num(raw?.data?.attributes?.token_prices?.[mint])
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export interface CoinGeckoOptions {
  apiKey: string
  baseUrl?: string
  ttlMs?: number
  fetchImpl?: typeof fetch
  now?: () => number
}

export function createCoinGeckoGet(opts: CoinGeckoOptions) {
  if (!opts.apiKey) throw new Error('COINGECKO_API_KEY is not set')
  const base = opts.baseUrl ?? COINGECKO_BASE_URL
  const ttl = opts.ttlMs ?? CACHE_TTL_MS
  const doFetch = opts.fetchImpl ?? fetch
  const now = opts.now ?? Date.now
  const cache = new Map<string, { expires: number; value: Promise<Raw> }>()

  /** GET with a 30 s cache. Returns null on 404 (CoinGecko doesn't know the thing). */
  return function get(path: string): Promise<Raw | null> {
    const hit = cache.get(path)
    if (hit && hit.expires > now()) return hit.value
    const value = (async (): Promise<Raw | null> => {
      let res: Response
      try {
        res = await doFetch(base + path, {
          headers: { 'x-cg-pro-api-key': opts.apiKey, accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        })
      } catch {
        throw new CgError(504, 'CoinGecko did not respond in time')
      }
      if (res.status === 404) return null
      if (res.status === 429) throw new CgError(503, 'CoinGecko rate limit reached, try again in a moment')
      if (!res.ok) throw new CgError(502, `CoinGecko returned ${res.status}`)
      try {
        return await res.json()
      } catch {
        throw new CgError(502, 'CoinGecko returned an unreadable response')
      }
    })()
    cache.set(path, { expires: now() + ttl, value })
    value.catch(() => cache.delete(path)) // never cache failures
    return value
  }
}

export function createCoinGecko(opts: CoinGeckoOptions): CoinGecko {
  const get = createCoinGeckoGet(opts)
  const enc = encodeURIComponent

  return {
    async simplePrice(id, vs) {
      const raw = await get(`/simple/price?ids=${enc(id)}&vs_currencies=${vs.map(enc).join(',')}`)
      const row = raw?.[id]
      if (!row) return null
      const out: Record<string, number> = {}
      for (const k of vs) {
        const n = num(row[k])
        if (n !== null) out[k] = n
      }
      return out
    },
    async tokenPriceUsd(mint) {
      return parseTokenPrice(await get(`/onchain/simple/networks/solana/token_price/${enc(mint)}`), mint)
    },
    async tokenInfo(mint) {
      return parseTokenInfo(await get(`/onchain/networks/solana/tokens/${enc(mint)}/info`))
    },
    async topHolders(mint, count = 10) {
      return parseHolders(await get(`/onchain/networks/solana/tokens/${enc(mint)}/top_holders?holders=${count}`))
    },
    async pool(address) {
      return parsePool(await get(`/onchain/networks/solana/pools/${enc(address)}`))
    },
    async walletPnl(address) {
      return parseWalletPnl(await get(`/onchain/wallets/${enc(address)}/pnl?networks=solana&per_page=300`))
    },
    async walletTrades(address, fromSec, toSec) {
      return parseWalletTrades(
        await get(`/onchain/networks/solana/wallets/${enc(address)}/trades?from=${fromSec}&to=${toSec}&per_page=300`),
      )
    },
    async walletBalances(address) {
      return parseWalletBalances(await get(`/onchain/wallets/${enc(address)}/balances?networks=solana&per_page=100`))
    },
    async tokenPools(mint) {
      return parsePools(await get(`/onchain/networks/solana/tokens/${enc(mint)}/pools`))
    },
    async coinDetail(id) {
      const q = 'localization=false&tickers=false&market_data=false&community_data=false&developer_data=false'
      return parseCoinDetail(await get(`/coins/${enc(id)}?${q}`))
    },
    async search(query) {
      return parseSearch(await get(`/search?query=${enc(query)}`))
    },
    async marketChart(id, vs, days) {
      return parseChart(await get(`/coins/${enc(id)}/market_chart?vs_currency=${enc(vs)}&days=${days}`))
    },
  }
}
