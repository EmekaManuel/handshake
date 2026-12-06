import { shortMint, SKR_COIN_ID, SKR_MINT } from './constants.js'
import type { CoinDetail, CoinGecko, SearchCoin } from './types.js'

export type VerifyStatus = 'VERIFIED' | 'IMPOSTER' | 'UNLISTED'

export interface VerifyResult {
  status: VerifyStatus
  /** The real coin's CoinGecko id (the one CoinGecko lists), or null when UNLISTED. */
  coinId: string | null
  /** The real coin's name and symbol, or null when UNLISTED. */
  name: string | null
  symbol: string | null
  /** The real coin's Solana contract. Present for VERIFIED and IMPOSTER. */
  officialMint: string | null
  /** What the scanned mint calls itself on-chain. */
  tokenName: string | null
  tokenSymbol: string | null
  message: string
}

/** A coin must rank at least this well for a same-symbol token to count as an imitation of it. */
const WELL_RANKED = 200
const MAX_CANDIDATES = 4
const MAX_WORD_SEARCHES = 2

const words = (s: string): string[] => s.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean)

type VerifyClient = Pick<CoinGecko, 'tokenInfo' | 'coinDetail' | 'search'>

/**
 * Real-coin check, per CLAUDE.md:
 *  1. Read the mint's on-chain token info (name, symbol, CoinGecko coin id).
 *  2. If it has a coin id and /coins/{id} lists this exact mint under platforms.solana: VERIFIED.
 *  3. Otherwise search the symbol. A well-ranked coin with the same symbol and a different Solana contract: IMPOSTER.
 *  4. Anything else: UNLISTED.
 *
 * Real fakes are often named "USDT-TRC20" or "ERC20-USDT", so the symbol is also split into words
 * and each word is searched. Coins with no Solana contract are skipped: there's no real mint to point to.
 */
export async function verifyMint(cg: VerifyClient, mint: string): Promise<VerifyResult> {
  const info = await cg.tokenInfo(mint)
  const tokenName = info?.name ?? null
  const tokenSymbol = info?.symbol ?? null

  const unlisted = (): VerifyResult => ({
    status: 'UNLISTED',
    coinId: null,
    name: null,
    symbol: null,
    officialMint: null,
    tokenName,
    tokenSymbol,
    message: "CoinGecko doesn't list this token; trade at your own risk.",
  })

  const verified = (coin: CoinDetail): VerifyResult => ({
    status: 'VERIFIED',
    coinId: coin.id,
    name: coin.name,
    symbol: coin.symbol.toUpperCase(),
    officialMint: mint,
    tokenName,
    tokenSymbol,
    message: `Verified: this is the real ${coin.name} (${coin.symbol.toUpperCase()}) listed on CoinGecko.`,
  })

  // Step 2: CoinGecko links this mint to a coin, and the coin lists this mint back.
  // SKR also has a known CoinGecko listing when token info temporarily omits the ID.
  const coinId = mint === SKR_MINT ? SKR_COIN_ID : info?.coinId
  if (coinId) {
    const coin = await cg.coinDetail(coinId)
    if (coin?.solanaMint === mint) return verified(coin)
  }

  if (!info) return unlisted()

  // Step 3: look for a well-ranked coin this token could be imitating.
  const symbolWords = words(info.symbol)
  const wholeName = info.name.toUpperCase().trim()
  const matches = (c: SearchCoin): boolean =>
    c.marketCapRank !== null &&
    c.marketCapRank <= WELL_RANKED &&
    (symbolWords.includes(c.symbol.toUpperCase()) || c.name.toUpperCase() === wholeName)

  const found = new Map<string, SearchCoin>()
  const collect = async (query: string): Promise<void> => {
    for (const c of await cg.search(query)) if (matches(c)) found.set(c.id, c)
  }
  if (info.symbol) await collect(info.symbol)
  if (found.size === 0 && symbolWords.length > 1) {
    for (const w of symbolWords.filter((x) => x.length >= 3).slice(0, MAX_WORD_SEARCHES)) await collect(w)
  }

  const candidates = [...found.values()]
    .sort((a, b) => (a.marketCapRank ?? Infinity) - (b.marketCapRank ?? Infinity))
    .slice(0, MAX_CANDIDATES)

  for (const c of candidates) {
    const coin = await cg.coinDetail(c.id)
    if (!coin?.solanaMint) continue
    if (coin.solanaMint === mint) return verified(coin)
    const real = coin.symbol.toUpperCase()
    return {
      status: 'IMPOSTER',
      coinId: coin.id,
      name: coin.name,
      symbol: real,
      officialMint: coin.solanaMint,
      tokenName,
      tokenSymbol,
      message: `This is not the real ${real}. The real one is ${shortMint(coin.solanaMint)}.`,
    }
  }

  return unlisted()
}
