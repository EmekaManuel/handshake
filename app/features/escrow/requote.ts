/**
 * Agreeing a new rate between two phones. The program stores no rate, so each side signs a memo naming
 * the trade and the rate, in a transaction that touches the trade address. A rate is agreed once both
 * the seller and the buyer have signed the same one. No React Native imports: this runs under Node too.
 */
export type Party = 'seller' | 'buyer'

export interface RateMessage {
  by: Party
  /** The rate exactly as signed, so that agreeing means agreeing to the same digits. */
  rate: string
  /** Unix seconds. */
  at: number
}

export interface Proposal extends RateMessage {
  ngnPerToken: number
}

export interface Settlement {
  /** The rate in force: the last one both sides signed, or the rate at lock. */
  ngnPerToken: number
  /** Unix seconds of the confirming signature; null while the lock rate stands. */
  agreedAt: number | null
  /** The newest offer still waiting for the other side. */
  pending: Proposal | null
}

/** An offer lapses after this long: the market it was priced on has moved. */
export const OFFER_TTL_SECS = 15 * 60

export const toRate = (ngnPerToken: number): string => ngnPerToken.toPrecision(10)

export const encodeRequote = (trade: string, rate: string): string => `handshake:v1;requote;trade=${trade};ngn=${rate}`

/** The rate a memo offers for this trade, or null if it isn't a re-quote of it. */
export function parseRequote(memo: string | null | undefined, trade: string): string | null {
  const match = /handshake:v1;requote;trade=([1-9A-HJ-NP-Za-km-z]{32,44});ngn=([0-9.e+-]+)/.exec(memo ?? '')
  if (!match || match[1] !== trade) return null
  const value = Number(match[2])
  return Number.isFinite(value) && value > 0 ? match[2]! : null
}

/** `messages` oldest first, each already checked to be signed by the party it names. */
export function settle(lockNgnPerToken: number, messages: RateMessage[], now: number): Settlement {
  let ngnPerToken = lockNgnPerToken
  let agreedAt: number | null = null
  let offers: Partial<Record<Party, RateMessage>> = {}
  for (const message of messages) {
    const other = offers[message.by === 'seller' ? 'buyer' : 'seller']
    if (other && other.rate === message.rate && message.at - other.at <= OFFER_TTL_SECS) {
      ngnPerToken = Number(message.rate)
      agreedAt = message.at
      offers = {}
    } else offers[message.by] = message
  }
  const open = Object.values(offers)
    .filter((o) => now - o.at <= OFFER_TTL_SECS)
    .sort((a, b) => b.at - a.at)[0]
  return { ngnPerToken, agreedAt, pending: open ? { ...open, ngnPerToken: Number(open.rate) } : null }
}

export type NextStep =
  /** Nothing on the table (or it is stale): offer today's rate. */
  | { kind: 'offer'; rate: string }
  /** The other side's offer is still close to the market: signing it agrees it. */
  | { kind: 'accept'; rate: string }
  /** Our own offer is out and still close to the market. */
  | { kind: 'waiting'; rate: string }

/** How far an open offer may sit from today's rate before a fresh one makes more sense (±1.5%). */
export const OFFER_TOLERANCE = 0.015

export function nextStep(me: Party, pending: Proposal | null, marketNgnPerToken: number): NextStep {
  if (pending && Math.abs(pending.ngnPerToken / marketNgnPerToken - 1) <= OFFER_TOLERANCE)
    return { kind: pending.by === me ? 'waiting' : 'accept', rate: pending.rate }
  return { kind: 'offer', rate: toRate(marketNgnPerToken) }
}
