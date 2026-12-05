import { STABLE_MINTS } from './constants.js'
import { scoreRisk } from './risk.js'
import type { CoinGecko, WalletBalances, WalletHolding, WalletPnl, WalletTrades } from './types.js'
import { CgError } from './coingecko.js'

const WINDOW_SEC = 30 * 86_400 // the longest span the trades endpoint accepts
export const WINDOWS = 12 // about a year of history
export const MAX_SCORED_TOKENS = 6
const MIN_HOLDING_USD = 1
const WRAPPED_SOL = 'So11111111111111111111111111111111111111112'

export interface WalletHoldings {
  totalUsd: number
  /** Value of the holdings that were checked: SOL, official stablecoins and the biggest other tokens. */
  checkedUsd: number
  highRiskUsd: number
  /** High-risk share of the checked value. Null when there is nothing to check. */
  highRiskSharePct: number | null
  highRiskTokens: { symbol: string; mint: string; score: number }[]
}

export interface WalletCard {
  address: string
  /** No trading history at all. Only true when CoinGecko answered and found nothing. */
  isNew: boolean
  /** Oldest trade seen in the last year of history. */
  firstSeen: string | null
  ageDays: number | null
  /** The wallet may be older than `ageDays`. */
  ageIsAtLeast: boolean
  trades: number | null
  tradesAtLeast: boolean
  realizedPnlUsd: number | null
  holdings: WalletHoldings | null
  missing: ('trade count' | 'wallet age' | 'holdings')[]
  source: 'CoinGecko'
  timestamp: string
}

const settled = <T>(p: Promise<T | null>): Promise<T | null> => p.catch(() => null)

/** Newest first. Ends on the last whole minute: CoinGecko rejects a window that reaches into the future. */
export function tradeWindows(now: Date, count = WINDOWS): { from: number; to: number }[] {
  const end = Math.floor(now.getTime() / 60_000) * 60
  return Array.from({ length: count }, (_, i) => ({ from: end - (i + 1) * WINDOW_SEC, to: end - i * WINDOW_SEC }))
}

export function readAge(windows: (WalletTrades | null)[], now: Date): Pick<WalletCard, 'firstSeen' | 'ageDays' | 'ageIsAtLeast'> {
  let oldest = -1
  windows.forEach((w, i) => {
    if (w?.oldest) oldest = i
  })
  if (oldest < 0) return { firstSeen: null, ageDays: null, ageIsAtLeast: false }
  const window = windows[oldest]!
  return {
    firstSeen: window.oldest,
    ageDays: Math.max(0, Math.floor((now.getTime() - Date.parse(window.oldest!)) / 86_400_000)),
    ageIsAtLeast: window.more || oldest === windows.length - 1 || windows.slice(oldest + 1).some((w) => w === null),
  }
}

async function scoreHolding(cg: CoinGecko, holding: WalletHolding, now: Date): Promise<number | null> {
  const [info, holders, pools] = await Promise.all([
    settled(cg.tokenInfo(holding.mint)),
    settled(cg.topHolders(holding.mint)),
    settled(cg.tokenPools(holding.mint)),
  ])
  // Without these two a score would flatter the token, so it counts as unchecked.
  if (!info || !pools) return null
  return scoreRisk({ mint: holding.mint, info, holders, pools, now }).score
}

export async function checkHoldings(cg: CoinGecko, balances: WalletBalances, now: Date): Promise<WalletHoldings> {
  const worth = balances.holdings.filter((h) => h.valueUsd >= MIN_HOLDING_USD).sort((a, b) => b.valueUsd - a.valueUsd)
  const safe = (h: WalletHolding) => h.native || h.mint === WRAPPED_SOL || STABLE_MINTS.has(h.mint)
  const toScore = worth.filter((h) => !safe(h)).slice(0, MAX_SCORED_TOKENS)
  const scores = await Promise.all(toScore.map((h) => scoreHolding(cg, h, now)))

  let checkedUsd = worth.filter(safe).reduce((s, h) => s + h.valueUsd, 0)
  let highRiskUsd = 0
  const highRiskTokens: WalletHoldings['highRiskTokens'] = []
  toScore.forEach((h, i) => {
    const score = scores[i]
    if (score === null || score === undefined) return
    checkedUsd += h.valueUsd
    if (score < 40) {
      highRiskUsd += h.valueUsd
      highRiskTokens.push({ symbol: h.symbol, mint: h.mint, score })
    }
  })
  return {
    totalUsd: balances.totalUsd,
    checkedUsd,
    highRiskUsd,
    highRiskSharePct: checkedUsd > 0 ? Math.round((highRiskUsd / checkedUsd) * 100) : null,
    highRiskTokens,
  }
}

const countTrades = (pnl: WalletPnl) => ({
  // Every swap is a sell of one token and a buy of another, so adding both sides would count it twice.
  trades: Math.max(pnl.buys, pnl.sells),
  tradesAtLeast: pnl.totalTokens > pnl.countedTokens,
})

/** The trust card: what this address's mainnet history looks like to CoinGecko. */
export async function walletCard(cg: CoinGecko, address: string, now: Date = new Date()): Promise<WalletCard> {
  const windows = tradeWindows(now)
  const read = (w: { from: number; to: number }) => settled(cg.walletTrades(address, w.from, w.to))
  const [pnl, recent] = await Promise.all([settled(cg.walletPnl(address)), read(windows[0]!)])

  const card: WalletCard = {
    address,
    isNew: false,
    firstSeen: null,
    ageDays: null,
    ageIsAtLeast: false,
    trades: null,
    tradesAtLeast: false,
    realizedPnlUsd: null,
    holdings: null,
    missing: [],
    source: 'CoinGecko',
    timestamp: now.toISOString(),
  }
  if (pnl && pnl.totalTokens === 0 && recent && !recent.oldest) return { ...card, isNew: true, trades: 0, realizedPnlUsd: 0 }

  const [older, balances] = await Promise.all([Promise.all(windows.slice(1).map(read)), settled(cg.walletBalances(address))])
  const history = [recent, ...older]
  if (!pnl && history.every((w) => w === null)) throw new CgError(502, 'CoinGecko could not read this wallet right now')

  if (pnl) Object.assign(card, countTrades(pnl), { realizedPnlUsd: pnl.realizedPnlUsd })
  else card.missing.push('trade count')
  Object.assign(card, readAge(history, now))
  if (card.firstSeen === null && history.some((w) => w === null)) card.missing.push('wallet age')
  if (balances) card.holdings = await checkHoldings(cg, balances, now)
  else card.missing.push('holdings')
  return card
}
