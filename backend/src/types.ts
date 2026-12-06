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
  /** CoinGecko's label for the account, e.g. "LP" for a liquidity pool. */
  label?: string | null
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

export interface WalletPnl {
  /** Tokens the wallet has ever traded. */
  totalTokens: number
  /** How many of them are in `buys` / `sells` (the response is paged). */
  countedTokens: number
  buys: number
  sells: number
  realizedPnlUsd: number | null
}

export interface WalletTrades {
  /** ISO timestamp of the oldest trade returned, null when the window has none. */
  oldest: string | null
  /** The window holds more trades than were returned. */
  more: boolean
}

export interface WalletHolding {
  mint: string
  symbol: string
  /** The chain's own currency (SOL), which has no token to score. */
  native: boolean
  valueUsd: number
  name?: string
  /** How many tokens are held, in whole tokens. */
  balance?: number
  priceUsd?: number
}

export interface WalletBalances {
  totalUsd: number
  holdings: WalletHolding[]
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
  topHolders(mint: string, count?: number): Promise<Holder[] | null>
  tokenPools(mint: string): Promise<Pool[] | null>
  pool(address: string): Promise<Pool | null>
  walletPnl(address: string): Promise<WalletPnl | null>
  walletTrades(address: string, fromSec: number, toSec: number): Promise<WalletTrades | null>
  walletBalances(address: string): Promise<WalletBalances | null>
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
  topHolders: { address: string; amount: number; label?: string | null }[]
}
