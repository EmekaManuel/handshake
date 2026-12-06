import { STABLE_MINTS } from './constants.js'

/** Selling more than this share of the biggest pool's money would move the price. */
export const WARN_SHARE = 0.02
/** Above this share the trade is blocked. */
export const BLOCK_SHARE = 0.1

export interface Sellability {
  level: 'ok' | 'warn' | 'block' | 'unknown'
  /** The trade's value as a share of the biggest pool, 0 to 1. Null when there is no pool to compare. */
  share: number | null
  tradeUsd: number
  message: string
}

/**
 * "Can you sell it?": the trade's value against the money in the coin's biggest pool.
 * Official stablecoins are skipped. Returns null for them.
 */
export function sellability(args: {
  mint: string
  amount: number
  priceUsd: number
  topPoolUsd: number | null
}): Sellability | null {
  if (STABLE_MINTS.has(args.mint)) return null
  const tradeUsd = args.amount * args.priceUsd
  if (args.topPoolUsd === null || args.topPoolUsd <= 0)
    return {
      level: 'unknown',
      share: null,
      tradeUsd,
      message: 'We can’t tell how easy this coin is to sell. Keep the amount small.',
    }
  const share = tradeUsd / args.topPoolUsd
  if (share > BLOCK_SHARE)
    return {
      level: 'block',
      share,
      tradeUsd,
      message: 'This amount is too big for this coin. The buyer couldn’t sell it without crashing the price. Lower the amount.',
    }
  if (share > WARN_SHARE)
    return {
      level: 'warn',
      share,
      tradeUsd,
      message: 'This amount is large for this coin. Selling it could lower the price you get.',
    }
  return { level: 'ok', share, tradeUsd, message: 'Easy to sell at this amount.' }
}
