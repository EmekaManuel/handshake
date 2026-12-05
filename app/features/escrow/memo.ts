/**
 * The program stores who, what and how much. Which mainnet token CoinGecko should price and watch,
 * and the naira rate agreed, travel as a memo in the same lock transaction: signed by the seller,
 * on chain, and readable by the buyer's phone.
 */
export interface TradeMemo {
  /** Mainnet mint of the reference token. */
  ref: string
  /** Naira per token agreed at lock. */
  ngnPerToken: number
}

const PREFIX = 'handshake:v1;'

export const encodeTradeMemo = ({ ref, ngnPerToken }: TradeMemo): string =>
  `${PREFIX}ref=${ref};ngn=${ngnPerToken.toPrecision(10)}`

/** Reads a memo as returned by getSignaturesForAddress, which may be prefixed with its length: "[57] ...". */
export function parseTradeMemo(memo: string | null | undefined): TradeMemo | null {
  if (!memo) return null
  const match = /handshake:v1;ref=([1-9A-HJ-NP-Za-km-z]{32,44});ngn=([0-9.e+-]+)/.exec(memo)
  if (!match) return null
  const ngnPerToken = Number(match[2])
  return Number.isFinite(ngnPerToken) && ngnPerToken > 0 ? { ref: match[1]!, ngnPerToken } : null
}
