export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
export const SKR_COIN_ID = 'seeker'
export const SOL_COIN_ID = 'solana'
/** Wrapped SOL, the token form of SOL that the escrow can hold. */
export const WSOL_MINT = 'So11111111111111111111111111111111111111112'

/** Official stablecoin mints on Solana mainnet. Keyed by mint, never by symbol, so a fake "USDT" gets full scoring. */
export const STABLE_MINTS: ReadonlySet<string> = new Set([USDT_MINT, USDC_MINT])

export const COINGECKO_BASE_URL = 'https://pro-api.coingecko.com/api/v3'
export const CACHE_TTL_MS = 30_000

/** CoinGecko ids used as the USD/NGN reference (USDT trades at about $1). */
export const REFERENCE_COIN_ID = 'tether'

export const PRICE_BAND = 0.015

export function shortMint(mint: string): string {
  return mint.length > 10 ? `${mint.slice(0, 4)}…${mint.slice(-4)}` : mint
}
