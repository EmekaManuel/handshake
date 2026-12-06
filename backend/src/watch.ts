import { STABLE_MINTS, WSOL_MINT } from './constants.js'
import type { Baseline, CoinGecko, Holder, Pool, TokenInfo } from './types.js'

export const PRICE_MOVE_LIMIT = 0.03
export const LIQUIDITY_DROP_LIMIT = 0.3
export const WHALE_DROP_LIMIT = 0.1
/** Fetched beyond the baseline's ten, so a holder who only slipped down the ranking is still found. */
export const WATCH_HOLDER_COUNT = 40

export type AlarmType = 'PRICE_MOVE' | 'LIQUIDITY_PULLED' | 'WHALE_SELLING' | 'AUTHORITY_CHANGED'

export interface Alarm {
  type: AlarmType
  message: string
}

export interface Snapshot {
  takenAt: string
  mint: string
  isStable: boolean
  priceUsd: number
  ngnPerToken: number
  agreedNgnPerToken: number
  /** Percent against the agreed naira rate. */
  priceChangePct: number
  /** The baseline's top pool, read again. Null when not watched (stablecoins) or not readable. */
  liquidity: { poolAddress: string; baselineUsd: number; currentUsd: number; changePct: number } | null
  /** Baseline top holders, excluding liquidity pools. */
  holders: { watched: number; unseen: number; worstDropPct: number } | null
  authorities: { mint: boolean | null; freeze: boolean | null; changed: ('mint' | 'freeze')[] } | null
  /** True when the holder list is deliberately not judged (wrapped SOL: its biggest holders are exchange and pool accounts). */
  holdersIgnored?: boolean
}

export interface WatchResult {
  snapshot: Snapshot
  alarms: Alarm[]
  /** Signals that couldn't be checked this time. They raise no alarm and clear none. */
  missing: AlarmType[]
}

export interface WatchInputs {
  mint: string
  baseline: Baseline
  agreedNgnPerToken: number
  priceUsd: number
  ngnPerUsd: number
  info: TokenInfo | null
  holders: Holder[] | null
  /** The pool at `baseline.topPool.address`, as it is now. */
  pool: Pool | null
  now?: Date
}

const pct = (fraction: number): number => Math.round(fraction * 1000) / 10
/** Two decimals, or four significant figures for tokens worth less than a naira. */
const naira = (n: number): string => {
  const digits = n >= 1 || n <= 0 ? 2 : 3 - Math.floor(Math.log10(n))
  return `₦${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function elapsed(fromIso: string, now: Date): string {
  const minutes = Math.max(1, Math.round((now.getTime() - Date.parse(fromIso)) / 60_000))
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`
  if (minutes < 60) return say(minutes, 'minute')
  if (minutes < 48 * 60) return say(Math.round(minutes / 60), 'hour')
  return say(Math.round(minutes / (24 * 60)), 'day')
}

function checkHolders(baseline: Baseline['topHolders'], fresh: Holder[]): Snapshot['holders'] {
  if (fresh.length === 0) return null
  const now = new Map(fresh.map((h) => [h.address, h]))
  const smallest = Math.min(...fresh.map((h) => h.amount))
  let watched = 0
  let unseen = 0
  let worst = 0
  for (const before of baseline) {
    const after = now.get(before.address)
    // A pool's own account shrinks whenever people buy. That isn't a whale; the liquidity rule covers pools.
    if (before.label === 'LP' || after?.label === 'LP' || !(before.amount > 0)) continue
    // Missing from the list means it holds no more than the smallest account that made it.
    const atMost = after ? after.amount : smallest
    const drop = 1 - atMost / before.amount
    if (!after && drop < WHALE_DROP_LIMIT) {
      unseen++
      continue
    }
    watched++
    worst = Math.max(worst, drop)
  }
  return watched === 0 ? null : { watched, unseen, worstDropPct: pct(worst) }
}

/**
 * The watchdog rules: compare the token now with the baseline taken at lock.
 * Official USDT/USDC are only watched on their naira price. Wrapped SOL skips the big-holder rule: its biggest
 * "holders" are exchange and pool accounts whose balances move for ordinary reasons, so it would cry wolf.
 */
export function evaluateWatch(input: WatchInputs): WatchResult {
  const { mint, baseline, agreedNgnPerToken, priceUsd, ngnPerUsd, info, holders, pool, now = new Date() } = input
  const stable = STABLE_MINTS.has(mint)
  const alarms: Alarm[] = []
  const missing: AlarmType[] = []
  const since = elapsed(baseline.takenAt, now)

  const ngnPerToken = priceUsd * ngnPerUsd
  const move = ngnPerToken / agreedNgnPerToken - 1
  // The tiny allowance keeps an exact 3% from being lost to floating point.
  if (Math.abs(move) >= PRICE_MOVE_LIMIT - 1e-9)
    alarms.push({
      type: 'PRICE_MOVE',
      message: `Price is ${pct(Math.abs(move))}% ${move > 0 ? 'above' : 'below'} the agreed rate: ${naira(ngnPerToken)} now, ${naira(agreedNgnPerToken)} agreed.`,
    })

  const snapshot: Snapshot = {
    takenAt: now.toISOString(),
    mint,
    isStable: stable,
    priceUsd,
    ngnPerToken,
    agreedNgnPerToken,
    priceChangePct: pct(move),
    liquidity: null,
    holders: null,
    authorities: null,
  }
  if (stable) return { snapshot, alarms, missing }

  const before = baseline.topPool
  if (before && before.reserveUsd > 0 && pool) {
    const change = pool.reserveUsd / before.reserveUsd - 1
    snapshot.liquidity = { poolAddress: before.address, baselineUsd: before.reserveUsd, currentUsd: pool.reserveUsd, changePct: pct(change) }
    if (-change >= LIQUIDITY_DROP_LIMIT - 1e-9)
      alarms.push({ type: 'LIQUIDITY_PULLED', message: `Liquidity down ${Math.round(-change * 100)}% in ${since}.` })
  } else missing.push('LIQUIDITY_PULLED')

  if (mint === WSOL_MINT) snapshot.holdersIgnored = true
  else {
    snapshot.holders = holders ? checkHolders(baseline.topHolders, holders) : null
    if (!snapshot.holders) missing.push('WHALE_SELLING')
  }
  if (snapshot.holders && snapshot.holders.worstDropPct >= WHALE_DROP_LIMIT * 100)
    alarms.push({ type: 'WHALE_SELLING', message: `A top-10 holder’s balance is down ${Math.round(snapshot.holders.worstDropPct)}% in ${since}.` })

  const comparable = (['mint', 'freeze'] as const).filter(
    (k) => baseline[`${k}Authority`] !== null && info !== null && info[`${k}Authority`] !== null,
  )
  if (info && comparable.length > 0) {
    const changed = comparable.filter((k) => baseline[`${k}Authority`] !== info[`${k}Authority`])
    snapshot.authorities = { mint: info.mintAuthority, freeze: info.freezeAuthority, changed }
    if (changed.length > 0)
      alarms.push({
        type: 'AUTHORITY_CHANGED',
        message: changed.map((k) => `The ${k} authority was ${info[`${k}Authority`] ? 'switched on' : 'revoked'} in ${since}.`).join(' '),
      })
  }
  if (comparable.length < 2) missing.push('AUTHORITY_CHANGED')

  return { snapshot, alarms, missing }
}

const settled = <T>(p: Promise<T | null>): Promise<T | null> => p.catch(() => null)

/** Takes a fresh snapshot from CoinGecko and judges it. Throws only if there is no price to judge. */
export async function runWatch(
  cg: CoinGecko,
  args: { mint: string; baseline: Baseline; agreedNgnPerToken: number; referenceCoinId: string; now?: Date },
): Promise<WatchResult | null> {
  const { mint, baseline } = args
  const stable = STABLE_MINTS.has(mint)
  const poolAddress = baseline.topPool?.address

  const readPool = async (): Promise<Pool | null> => {
    if (stable || !poolAddress) return null
    const listed = (await cg.tokenPools(mint))?.find((p) => p.address === poolAddress)
    // A drained pool can fall off the token's list, so ask for it by address.
    return listed ?? cg.pool(poolAddress)
  }

  const [priceUsd, usdt, info, holders, pool] = await Promise.all([
    cg.tokenPriceUsd(mint),
    cg.simplePrice(args.referenceCoinId, ['usd', 'ngn']),
    stable ? null : settled(cg.tokenInfo(mint)),
    stable || mint === WSOL_MINT ? null : settled(cg.topHolders(mint, WATCH_HOLDER_COUNT)),
    settled(readPool()),
  ])
  if (priceUsd === null || !usdt?.usd || !usdt.ngn) return null

  return evaluateWatch({
    mint,
    baseline,
    agreedNgnPerToken: args.agreedNgnPerToken,
    priceUsd,
    ngnPerUsd: usdt.ngn / usdt.usd,
    info,
    holders,
    pool,
    now: args.now,
  })
}
