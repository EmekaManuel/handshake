// Practice trades: a bot plays the seller, so one person with one phone can run a whole trade.
import { USDT_MINT, REFERENCE_COIN_ID } from './constants.js'
import type { PracticeChain, Sent } from './escrow.js'
import { verifyRelease, type Check } from './release-qr.js'
import { HUSDT_DECIMALS } from './solana.js'
import type { CoinGecko } from './types.js'

export const PRACTICE_HUSDT = 25
export const PRACTICE_EXPIRY_SECS = 1800
/** An open practice trade with less time than this left isn't worth handing back. */
const REUSE_ABOVE_SECS = 300
const SWEEP_AT_MOST = 3

export interface PracticeTrade {
  trade: string
  seller: string
  husdt: number
  expiryTs: number
  /** True when this is a practice trade the buyer already had open. */
  reused: boolean
  confirmed: boolean
}

/** The buyer's open practice trade with the most time left, if it has enough. */
export async function openPracticeTrade(chain: PracticeChain, buyer: string, nowSecs: number): Promise<PracticeTrade | null> {
  const [best] = (await chain.openTrades(buyer)).sort((a, b) => b.expiryTs - a.expiryTs)
  if (!best || best.expiryTs - nowSecs < REUSE_ABOVE_SECS) return null
  const husdt = Number(best.amount) / 10 ** HUSDT_DECIMALS
  return { trade: best.address, seller: chain.bot, husdt, expiryTs: best.expiryTs, reused: true, confirmed: true }
}

/** Returns the tokens of expired practice trades to the bot, so abandoned practice doesn't drain it. */
export async function sweepExpired(chain: PracticeChain, nowSecs: number): Promise<number> {
  const expired = (await chain.openTrades()).filter((t) => t.expiryTs < nowSecs - 5).slice(0, SWEEP_AT_MOST)
  const results = await Promise.allSettled(expired.map((t) => chain.reclaim(t)))
  return results.filter((r) => r.status === 'fulfilled').length
}

/** The bot locks test hUSDT to the buyer at CoinGecko's naira rate for USDT right now. Null without a rate. */
export async function lockPracticeTrade(cg: CoinGecko, chain: PracticeChain, buyer: string, nowSecs: number): Promise<PracticeTrade | null> {
  const [priceUsd, usdt] = await Promise.all([cg.tokenPriceUsd(USDT_MINT), cg.simplePrice(REFERENCE_COIN_ID, ['usd', 'ngn'])])
  if (priceUsd === null || !usdt?.usd || !usdt.ngn) return null
  const ngnPerToken = priceUsd * (usdt.ngn / usdt.usd)
  if (!Number.isFinite(ngnPerToken) || ngnPerToken <= 0) return null
  const sent = await chain.lock({
    buyer,
    amount: BigInt(PRACTICE_HUSDT) * 10n ** BigInt(HUSDT_DECIMALS),
    expirySecs: PRACTICE_EXPIRY_SECS,
    memo: `handshake:v1;ref=${USDT_MINT};ngn=${ngnPerToken.toPrecision(10)}`,
  })
  return { trade: sent.trade, seller: chain.bot, husdt: PRACTICE_HUSDT, expiryTs: nowSecs + PRACTICE_EXPIRY_SECS, reused: false, confirmed: sent.confirmed }
}

export type ReleaseOutcome =
  | { status: 'not-practice' }
  | { status: 'refused'; checks: Check[] }
  | { status: 'ready'; buyer: string; checks: Check[]; release: () => Promise<Sent> }

/** Judges the buyer's signed code exactly as the app does. Only the bot's own trades can be released. */
export async function checkPracticeRelease(chain: PracticeChain, trade: string, qrPayload: string, nowSecs: number): Promise<ReleaseOutcome> {
  const onChain = await chain.fetchTrade(trade)
  if (onChain && onChain.seller !== chain.bot) return { status: 'not-practice' }
  const verdict = verifyRelease(qrPayload, { trade, onChain, now: nowSecs })
  if (!verdict.ok || !onChain) return { status: 'refused', checks: verdict.checks }
  return { status: 'ready', buyer: onChain.buyer, checks: verdict.checks, release: () => chain.release(onChain) }
}
