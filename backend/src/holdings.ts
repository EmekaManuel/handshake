import { SKR_MINT, USDC_MINT, USDT_MINT, WSOL_MINT } from './constants.js'
import type { WalletHolding } from './types.js'

export interface Holding {
  /** The mainnet token CoinGecko prices. SOL shows as wrapped SOL, the form the escrow holds. */
  mint: string
  symbol: string
  name: string
  balance: number | null
  valueUsd: number
  valueNgn: number
}

const FIRST = [USDT_MINT, USDC_MINT, WSOL_MINT, SKR_MINT]

/** The seller's priced holdings with naira values. USDT, USDC, SOL and SKR come first when held, then the rest by value. */
export function listHoldings(holdings: WalletHolding[], ngnPerUsd: number): Holding[] {
  const rows = holdings.map((h): Holding => ({
    mint: h.native ? WSOL_MINT : h.mint,
    symbol: h.native ? 'SOL' : h.symbol,
    name: h.native ? 'Solana' : (h.name ?? h.symbol),
    balance: h.balance ?? null,
    valueUsd: h.valueUsd,
    valueNgn: h.valueUsd * ngnPerUsd,
  }))
  const rank = (m: string) => {
    const i = FIRST.indexOf(m)
    return i < 0 ? FIRST.length : i
  }
  return rows.sort((a, b) => rank(a.mint) - rank(b.mint) || b.valueUsd - a.valueUsd)
}
