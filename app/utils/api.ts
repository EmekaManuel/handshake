// Client for the Handshake backend. All CoinGecko data comes through it; the app never talks to
// CoinGecko directly and holds no CoinGecko key.

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '')

export type VerifyStatus = 'VERIFIED' | 'IMPOSTER' | 'UNLISTED'

export interface VerifyResult {
  status: VerifyStatus
  coinId: string | null
  name: string | null
  symbol: string | null
  officialMint: string | null
  tokenName: string | null
  tokenSymbol: string | null
  message: string
}

export interface Quote {
  ref: string
  amount: number
  priceUsd: number
  ngnPerUsd: number
  ngnPerToken: number
  nairaMid: number
  band: { pct: number; low: number; high: number }
  sevenDay: { low: number; high: number; current: number; position: number } | null
  source: 'CoinGecko'
  timestamp: string
}

export interface RiskResult {
  ref: string
  /** Null, with level Unknown, when CoinGecko had nothing to check. */
  score: number | null
  level: 'Low' | 'Medium' | 'High' | 'Unknown'
  reasons: string[]
  missing: string[]
  baseline: unknown
  source: 'CoinGecko'
  timestamp: string
}

export type AlarmType = 'PRICE_MOVE' | 'LIQUIDITY_PULLED' | 'WHALE_SELLING' | 'AUTHORITY_CHANGED'

export interface Alarm {
  type: AlarmType
  message: string
}

export interface WatchResult {
  snapshot: {
    takenAt: string
    mint: string
    isStable: boolean
    priceUsd: number
    ngnPerToken: number
    agreedNgnPerToken: number
    priceChangePct: number
    liquidity: { poolAddress: string; baselineUsd: number; currentUsd: number; changePct: number } | null
    holders: { watched: number; unseen: number; worstDropPct: number } | null
    authorities: { mint: boolean | null; freeze: boolean | null; changed: ('mint' | 'freeze')[] } | null
  }
  alarms: Alarm[]
  /** Signals that couldn't be checked this time. */
  missing: AlarmType[]
  source: 'CoinGecko'
  timestamp: string
}

export interface ReplayResult extends WatchResult {
  replay: {
    id: string
    symbol: string
    token: string
    pool: string
    step: number
    steps: number
    recordedAt: string
    method?: 'historical'
  }
}

export interface PracticeTrade {
  trade: string
  seller: string
}

export interface WalletCard {
  address: string
  isNew: boolean
  firstSeen: string | null
  ageDays: number | null
  ageIsAtLeast: boolean
  trades: number | null
  tradesAtLeast: boolean
  realizedPnlUsd: number | null
  holdings: {
    totalUsd: number
    checkedUsd: number
    highRiskUsd: number
    highRiskSharePct: number | null
    highRiskTokens: { symbol: string; mint: string; score: number }[]
  } | null
  missing: ('trade count' | 'wallet age' | 'holdings')[]
  source: 'CoinGecko'
  timestamp: string
}

export class ApiError extends Error {}

export const apiGet = <T>(path: string, signal?: AbortSignal): Promise<T> => request<T>(path, { signal })

export const apiPost = <T>(path: string, body: unknown): Promise<T> =>
  request<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

async function request<T>(path: string, init: RequestInit): Promise<T> {
  if (!API_URL) throw new ApiError('EXPO_PUBLIC_API_URL is not set, so the app does not know where the backend is')
  let res: Response
  try {
    res = await fetch(API_URL + path, init)
  } catch {
    if (init.signal?.aborted) throw new ApiError('Cancelled')
    throw new ApiError('Could not reach the Handshake server. Check your connection.')
  }
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const message = (body as { error?: { message?: string } } | null)?.error?.message
    throw new ApiError(message ?? `The server returned ${res.status}`)
  }
  return body as T
}

export const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
