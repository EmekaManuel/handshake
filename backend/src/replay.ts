// Replays a recorded rug through the same watchdog rules as a live check.
import { replays } from '../replays/index.js'
import { buildBaseline } from './risk.js'
import type { Holder, Pool, TokenInfo } from './types.js'
import { evaluateWatch, type WatchResult } from './watch.js'

export interface ReplayStep {
  at: string
  priceUsd: number
  reserveUsd: number
  mintAuthority: boolean | null
  freezeAuthority: boolean | null
  holders: Holder[] | null
  evidence?: {
    candle: [timestamp: number, open: number, high: number, low: number, close: number, volume: number]
    signature: string
    baseBalance: number
    usdcBalance: number
  }
}

export interface Replay {
  id: string
  symbol: string
  token: string
  pool: string
  recordedAt: string
  ngnPerUsd: number
  method?: 'historical'
  /** Oldest first. The first is the baseline, as if the trade had been locked then. */
  steps: ReplayStep[]
}

export interface ReplayResult extends WatchResult {
  source: 'CoinGecko'
  /** When this reading occurred. */
  timestamp: string
  replay: {
    id: string
    symbol: string
    token: string
    pool: string
    step: number
    steps: number
    recordedAt: string
    method?: Replay['method']
  }
}

/** `latest` names the most recently recorded rug. */
export const findReplay = (id: string): Replay | undefined => (id === 'latest' ? replays[0] : replays.find((r) => r.id === id))

const infoAt = (replay: Replay, step: ReplayStep): TokenInfo => ({
  address: replay.token,
  name: replay.symbol,
  symbol: replay.symbol,
  decimals: null,
  coinId: null,
  mintAuthority: step.mintAuthority,
  freezeAuthority: step.freezeAuthority,
  holders: null,
  gtVerified: false,
})

const poolAt = (replay: Replay, step: ReplayStep): Pool => ({
  address: replay.pool,
  name: replay.symbol,
  reserveUsd: step.reserveUsd,
  createdAt: null,
  h1Buys: 0,
  h1Sells: 0,
})

/** Step `t` of the timeline, clamped to its ends, in the shape of /api/watch. */
export function replayStep(replay: Replay, t: number): ReplayResult {
  const index = Math.min(Math.max(0, t), replay.steps.length - 1)
  const first = replay.steps[0]!
  const step = replay.steps[index]!
  const baseline = buildBaseline({
    mint: replay.token,
    priceUsd: first.priceUsd,
    info: infoAt(replay, first),
    holders: first.holders,
    pools: [poolAt(replay, first)],
    now: new Date(first.at),
  })
  const result = evaluateWatch({
    mint: replay.token,
    baseline,
    agreedNgnPerToken: first.priceUsd * replay.ngnPerUsd,
    priceUsd: step.priceUsd,
    ngnPerUsd: replay.ngnPerUsd,
    info: infoAt(replay, step),
    holders: step.holders,
    pool: poolAt(replay, step),
    now: new Date(step.at),
  })
  const { id, symbol, token, pool, recordedAt } = replay
  return {
    ...result,
    source: 'CoinGecko',
    timestamp: step.at,
    replay: { id, symbol, token, pool, step: index, steps: replay.steps.length, recordedAt, method: replay.method },
  }
}
