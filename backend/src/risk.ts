import { STABLE_MINTS, WSOL_MINT } from './constants.js'
import type { Baseline, Holder, Pool, RiskLevel, TokenInfo } from './types.js'

export interface Deduction {
  code: 'MINT_AUTHORITY' | 'FREEZE_AUTHORITY' | 'TOP_HOLDERS' | 'LOW_LIQUIDITY' | 'NEW_POOL' | 'SELL_PRESSURE'
  points: number
  reason: string
}

export interface RiskResult {
  /** 0-100. Null when none of the checks could run: no data is not a clean bill of health. */
  score: number | null
  level: RiskLevel | 'Unknown'
  /** Plain-English reason for every deduction. Empty means no red flags were found. */
  reasons: string[]
  deductions: Deduction[]
  /** Signals we couldn't check because CoinGecko had no data. Not scored either way. */
  missing: string[]
}

export interface RiskInputs {
  mint: string
  info: TokenInfo | null
  holders: Holder[] | null
  pools: Pool[] | null
  now?: Date
}

export const LIQUIDITY_FLOOR_USD = 50_000
export const NEW_POOL_DAYS = 7
export const TOP10_LIMIT_PCT = 50
export const SELL_SHARE_LIMIT = 0.7
/** Under this many trades in the last hour the sell share is noise, so we don't score it. */
export const MIN_TRADES_FOR_SELL_SIGNAL = 10

export const levelFor = (score: number): RiskLevel => (score >= 70 ? 'Low' : score >= 40 ? 'Medium' : 'High')

const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`

/**
 * Risk score: start at 100, floor 0.
 * mint authority -25, freeze authority -20, top-10 holders > 50% -20, top pool liquidity < $50k -20,
 * top pool younger than 7 days -10, sells > 70% of last-hour trades -10.
 * Official USDT/USDC and wrapped SOL (matched by mint, not symbol) skip everything except liquidity: SOL has
 * no creator, and its biggest "holders" are exchange and pool accounts, so concentration and pool age say nothing.
 */
export function scoreRisk({ mint, info, holders, pools, now = new Date() }: RiskInputs): RiskResult {
  const stable = STABLE_MINTS.has(mint) || mint === WSOL_MINT
  const deductions: Deduction[] = []
  const missing: string[] = []
  const add = (d: Deduction): void => void deductions.push(d)

  if (!stable) {
    if (!info) missing.push('token info')
    if (info?.mintAuthority === true)
      add({ code: 'MINT_AUTHORITY', points: 25, reason: 'The creator can still mint new tokens, which can dilute what you hold.' })
    if (info && info.mintAuthority === null) missing.push('mint authority')
    if (info?.freezeAuthority === true)
      add({ code: 'FREEZE_AUTHORITY', points: 20, reason: 'The creator can freeze token accounts, so your tokens could be locked.' })
    if (info && info.freezeAuthority === null) missing.push('freeze authority')

    if (holders === null || holders.length === 0) missing.push('top holders')
    else {
      const top10 = holders.slice(0, 10).reduce((sum, h) => sum + h.percentage, 0)
      if (top10 > TOP10_LIMIT_PCT)
        add({ code: 'TOP_HOLDERS', points: 20, reason: `The top 10 holders own ${top10.toFixed(0)}% of the supply.` })
    }
  }

  // Liquidity applies to everything, stablecoins included.
  const top = pools?.[0]
  if (pools === null) missing.push('pools')
  else if (!top)
    add({ code: 'LOW_LIQUIDITY', points: 20, reason: 'CoinGecko sees no trading pool for this token, so there is nowhere to sell it.' })
  else if (top.reserveUsd < LIQUIDITY_FLOOR_USD)
    add({
      code: 'LOW_LIQUIDITY',
      points: 20,
      reason: `Only ${usd(top.reserveUsd)} of liquidity in the biggest pool, so a sale could move the price a lot.`,
    })

  if (!stable && top) {
    if (top.createdAt) {
      const ageDays = (now.getTime() - Date.parse(top.createdAt)) / 86_400_000
      if (ageDays < NEW_POOL_DAYS)
        add({
          code: 'NEW_POOL',
          points: 10,
          reason: `The biggest pool is only ${plural(Math.max(0, Math.floor(ageDays)), 'day')} old.`,
        })
    }
    const trades = top.h1Buys + top.h1Sells
    if (trades >= MIN_TRADES_FOR_SELL_SIGNAL && top.h1Sells / trades > SELL_SHARE_LIMIT)
      add({
        code: 'SELL_PRESSURE',
        points: 10,
        reason: `${Math.round((top.h1Sells / trades) * 100)}% of trades in the last hour were sells.`,
      })
  }

  const authoritiesRead = !stable && !!info && (info.mintAuthority !== null || info.freezeAuthority !== null)
  const holdersRead = !stable && !!holders?.length
  if (pools === null && !authoritiesRead && !holdersRead) return { score: null, level: 'Unknown', reasons: [], deductions, missing }

  const score = Math.max(0, 100 - deductions.reduce((s, d) => s + d.points, 0))
  return { score, level: levelFor(score), reasons: deductions.map((d) => d.reason), deductions, missing }
}

/** Snapshot taken at lock time. The watchdog compares fresh snapshots against this. */
export function buildBaseline(args: {
  mint: string
  priceUsd: number | null
  info: TokenInfo | null
  holders: Holder[] | null
  pools: Pool[] | null
  now?: Date
}): Baseline {
  const top = args.pools?.[0]
  return {
    takenAt: (args.now ?? new Date()).toISOString(),
    mint: args.mint,
    isStable: STABLE_MINTS.has(args.mint),
    priceUsd: args.priceUsd,
    mintAuthority: args.info?.mintAuthority ?? null,
    freezeAuthority: args.info?.freezeAuthority ?? null,
    topPool: top ? { address: top.address, reserveUsd: top.reserveUsd } : null,
    topHolders: (args.holders ?? []).slice(0, 10).map((h) => ({ address: h.address, amount: h.amount, label: h.label ?? null })),
  }
}
