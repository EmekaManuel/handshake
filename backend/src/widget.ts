import { REFERENCE_COIN_ID } from './constants.js'
import type { ChainTrade } from './escrow.js'
import { sevenDayRange } from './quote.js'
import type { ChartPoint, CoinGecko } from './types.js'
import type { Alarm, AlarmType } from './watch.js'

const DAY = 24 * 60 * 60 * 1000
const CACHE_MS = 60_000

export interface WidgetVerdict {
  checkedAt: string
  alarms: Alarm[]
  missing: AlarmType[]
}

type TradeReader = (trade: string) => Promise<ChainTrade | null>
type VerdictReader = (trade: string) => Promise<WidgetVerdict | null>

function changeSinceYesterday(points: ChartPoint[], rate: number, now: number): number | null {
  const target = now - DAY
  let closest: ChartPoint | undefined
  for (const point of points) {
    if (!closest || Math.abs(point.t - target) < Math.abs(closest.t - target)) closest = point
  }
  if (!closest || Math.abs(closest.t - target) > 3 * 60 * 60 * 1000) return null
  return (rate / closest.price - 1) * 100
}

export function createWidgetMarket(cg: CoinGecko, now: () => number) {
  async function load() {
    const [price, chart] = await Promise.all([
      cg.simplePrice(REFERENCE_COIN_ID, ['ngn']),
      cg.marketChart(REFERENCE_COIN_ID, 'ngn', 7).catch(() => null),
    ])
    const rate = price?.ngn
    if (!rate || !Number.isFinite(rate) || rate <= 0) return null
    const at = now()
    const points = (chart ?? []).filter(({ t, price }) =>
      Number.isFinite(price) && price > 0 && t >= at - 7 * DAY && t <= at)
    return {
      ngnPerUsdt: rate,
      sevenDay: sevenDayRange(points, rate),
      change24h: changeSinceYesterday(points, rate, at),
      updatedAt: new Date(at).toISOString(),
      attribution: 'Data provided by CoinGecko',
    }
  }
  let cache: { expires: number; result: ReturnType<typeof load> } | undefined
  return () => {
    const at = now()
    if (cache && at < cache.expires) return cache.result
    const result = load()
    cache = { expires: at + CACHE_MS, result }
    void result.then((data) => {
      if (!data && cache?.result === result) cache = undefined
    }, () => {
      if (cache?.result === result) cache = undefined
    })
    return result
  }
}

export async function widgetTrade(trade: string, now: number, readTrade?: TradeReader, readVerdict?: VerdictReader) {
  try {
    if (!readTrade) return { address: trade, status: 'unavailable' as const, verdict: null }
    const account = await readTrade(trade)
    if (!account) return { address: trade, status: 'closed' as const, verdict: null }
    if (account.expiryTs < Math.floor(now / 1000)) return { address: trade, status: 'expired' as const, verdict: null }
    const verdict = await readVerdict?.(trade).catch(() => null)
    return { address: trade, status: 'locked' as const, verdict: verdict ?? null }
  } catch {
    return { address: trade, status: 'unavailable' as const, verdict: null }
  }
}
