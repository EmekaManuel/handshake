export interface TokenInfo {
  address: string
  name: string
  symbol: string
  decimals: number | null
  /** CoinGecko coin id, when CoinGecko links this mint to a listed coin. */
  coinId: string | null
  /** true = authority exists, false = revoked, null = CoinGecko doesn't say. */
  mintAuthority: boolean | null
  freezeAuthority: boolean | null
  holders: number | null
  gtVerified: boolean
}

export interface Holder {
  address: string
  /** Percent of supply, 0-100. */
  percentage: number
  amount: number
}

export interface Pool {
  address: string
  name: string
  reserveUsd: number
  /** ISO timestamp, null if unknown. */
  createdAt: string | null
  h1Buys: number
  h1Sells: number
}

export interface CoinDetail {
  id: string
  name: string
  symbol: string
  /** The coin's contract on Solana, from `platforms.solana`. */
  solanaMint: string | null
}

export interface SearchCoin {
  id: string
  name: string
  symbol: string
  marketCapRank: number | null
}

export interface ChartPoint {
  /** Unix ms */
  t: number
  price: number
}

/** The slice of the CoinGecko client the business logic depends on (easy to fake in tests). */
export interface CoinGecko {
  simplePrice(id: string, vs: string[]): Promise<Record<string, number> | null>
  tokenPriceUsd(mint: string): Promise<number | null>
  tokenInfo(mint: string): Promise<TokenInfo | null>
  topHolders(mint: string): Promise<Holder[] | null>
  tokenPools(mint: string): Promise<Pool[] | null>
  coinDetail(id: string): Promise<CoinDetail | null>
  search(query: string): Promise<SearchCoin[]>
  marketChart(id: string, vs: string, days: number): Promise<ChartPoint[] | null>
}

export type RiskLevel = 'Low' | 'Medium' | 'High'

export interface Baseline {
  takenAt: string
  mint: string
  isStable: boolean
  priceUsd: number | null
  mintAuthority: boolean | null
  freezeAuthority: boolean | null
  topPool: { address: string; reserveUsd: number } | null
  topHolders: { address: string; amount: number }[]
}
