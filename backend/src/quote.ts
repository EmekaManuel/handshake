import { PRICE_BAND } from './constants.js'
import type { ChartPoint } from './types.js'

export interface Quote {
  ref: string
  amount: number
  priceUsd: number
  /** USD to naira, from CoinGecko's Tether prices (NGN price / USD price of USDT). */
  ngnPerUsd: number
  ngnPerToken: number
  nairaMid: number
  band: { pct: number; low: number; high: number }
  /** 7-day range in NGN per USD or per reference token (0 = at the low, 1 = at the high). */
  sevenDay: { low: number; high: number; current: number; position: number } | null
  sevenDayUnit?: 'token'
  source: 'CoinGecko'
  timestamp: string
}

export function sevenDayRange(points: ChartPoint[], current: number): Quote['sevenDay'] {
  if (points.length === 0) return null
  const prices = [...points.map((p) => p.price), current]
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  const position = high === low ? 0.5 : (current - low) / (high - low)
  return { low, high, current, position: Math.min(1, Math.max(0, position)) }
}

export function computeQuote(args: {
  ref: string
  amount: number
  priceUsd: number
  usdtUsd: number
  usdtNgn: number
  /** Tether/NGN or reference token/NGN market chart for the last 7 days. */
  chartNgn: ChartPoint[] | null
  chartIsForToken?: boolean
  now?: Date
}): Quote {
  const ngnPerUsd = args.usdtNgn / args.usdtUsd
  const ngnPerToken = args.priceUsd * ngnPerUsd
  const nairaMid = args.amount * ngnPerToken
  const points = args.chartIsForToken
    ? args.chartNgn
    : args.chartNgn?.map((point) => ({ t: point.t, price: point.price / args.usdtUsd }))
  return {
    ref: args.ref,
    amount: args.amount,
    priceUsd: args.priceUsd,
    ngnPerUsd,
    ngnPerToken,
    nairaMid,
    band: { pct: PRICE_BAND, low: nairaMid * (1 - PRICE_BAND), high: nairaMid * (1 + PRICE_BAND) },
    sevenDay: points ? sevenDayRange(points, args.chartIsForToken ? ngnPerToken : ngnPerUsd) : null,
    ...(args.chartIsForToken && { sevenDayUnit: 'token' as const }),
    source: 'CoinGecko',
    timestamp: (args.now ?? new Date()).toISOString(),
  }
}
