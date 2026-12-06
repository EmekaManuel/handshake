import { TEST_MINT, TEST_TOKEN_DECIMALS, TEST_TOKEN_SYMBOL } from './config'

/** Wrapped SOL: the token form of SOL. The mint address is the same on devnet and mainnet. */
export const WSOL_MINT = 'So11111111111111111111111111111111111111112'

/** What a trade's locked coins are called and how they are counted. Null for a mint this app did not lock. */
export function escrowToken(mint: string): { symbol: string; decimals: number } | null {
  if (mint === TEST_MINT) return { symbol: TEST_TOKEN_SYMBOL, decimals: TEST_TOKEN_DECIMALS }
  if (mint === WSOL_MINT) return { symbol: 'SOL', decimals: 9 }
  return null
}

/** The coin to lock for a coin CoinGecko prices. SOL locks as wrapped SOL; everything else locks the practice token. */
export const lockMintFor = (ref: string): string => (ref === WSOL_MINT ? WSOL_MINT : TEST_MINT)
