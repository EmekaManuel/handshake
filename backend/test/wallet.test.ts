import { describe, expect, it } from 'vitest'
import { createApp } from '../src/routes.js'
import { CgError, parseWalletBalances, parseWalletPnl, parseWalletTrades } from '../src/coingecko.js'
import type { CoinGecko, WalletTrades } from '../src/types.js'
import { WINDOWS, readAge, tradeWindows, walletCard } from '../src/wallet.js'
import { fixture, info, stubCg } from './helpers.js'

const WALLET = 'FtWj7MLjfwSSShy84MvLuqY79864fEVJ5hrXNKEWsYbL'
const NOW = new Date('2026-12-05T18:00:00Z')
const pnl = parseWalletPnl(fixture('wallet-pnl'))!
const trades = parseWalletTrades(fixture('wallet-trades'))!
const balances = parseWalletBalances(fixture('wallet-balances'))!
const none: WalletTrades = { oldest: null, more: false }
const boom = async (): Promise<never> => {
  throw new Error('down')
}

/** Answers trade windows by their position: 0 is the latest 30 days. */
const history = (byWindow: Record<number, WalletTrades>): CoinGecko['walletTrades'] => {
  const windows = tradeWindows(NOW)
  return async (_address, from) => byWindow[windows.findIndex((w) => w.from === from)] ?? none
}

describe('wallet parsers on recorded responses', () => {
  it('reads PnL totals', () => {
    expect(pnl).toMatchObject({ totalTokens: 16, countedTokens: 16, buys: 78, sells: 78 })
    expect(pnl.realizedPnlUsd).toBeCloseTo(8089.52, 1)
  })

  it('reads the oldest trade of a window', () => {
    expect(trades).toEqual({ oldest: '2026-12-04T07:01:52Z', more: true })
  })

  it('reads balances and marks the native coin', () => {
    expect(balances.totalUsd).toBeCloseTo(11038.85, 1)
    expect(balances.holdings.find((h) => h.native)?.symbol).toBe('SOL')
  })

  it('reads an empty wallet', () => {
    expect(parseWalletPnl(fixture('wallet-pnl-empty'))).toMatchObject({ totalTokens: 0, buys: 0 })
  })
})

describe('trade history windows', () => {
  it('are contiguous 30-day spans reaching about a year back', () => {
    const w = tradeWindows(NOW)
    expect(w).toHaveLength(WINDOWS)
    expect(tradeWindows(new Date('2026-12-05T18:00:59.999Z'))[0]!.to).toBe(Date.parse('2026-12-05T18:00:00Z') / 1000)
    expect(w.every((x, i) => x.to - x.from === 30 * 86_400 && (i === 0 || x.to === w[i - 1]!.from))).toBe(true)
  })

  it('takes age from the oldest window with trades', () => {
    const w = Array.from({ length: WINDOWS }, (): WalletTrades | null => none)
    w[0] = { oldest: '2026-12-01T00:00:00Z', more: true }
    w[3] = { oldest: '2026-08-27T18:00:00Z', more: false }
    expect(readAge(w, NOW)).toEqual({ firstSeen: '2026-08-27T18:00:00Z', ageDays: 100, ageIsAtLeast: false })
    expect(readAge([...w.slice(0, 5), null, ...w.slice(6)], NOW).ageIsAtLeast).toBe(true)
  })
})

describe('trust card', () => {
  it('calls a wallet with no history new', async () => {
    const cg = stubCg({ walletPnl: async () => parseWalletPnl(fixture('wallet-pnl-empty')), walletTrades: history({}) })
    expect(await walletCard(cg, WALLET, NOW)).toMatchObject({ isNew: true, trades: 0, firstSeen: null, missing: [] })
  })

  it('does not call it new when trades exist that PnL has not caught up with', async () => {
    const cg = stubCg({ walletPnl: async () => parseWalletPnl(fixture('wallet-pnl-empty')), walletTrades: history({ 0: trades }) })
    expect((await walletCard(cg, WALLET, NOW)).isNew).toBe(false)
  })

  it('never calls a wallet new just because CoinGecko failed', async () => {
    const card = await walletCard(stubCg({ walletPnl: boom, walletTrades: history({}) }), WALLET, NOW)
    expect(card.isNew).toBe(false)
    expect(card.missing).toContain('trade count')
  })

  it('fails when neither PnL nor trades can be read', async () => {
    await expect(walletCard(stubCg({ walletPnl: boom, walletTrades: boom }), WALLET, NOW)).rejects.toBeInstanceOf(CgError)
  })

  it('summarises age, trades, profit and risky holdings', async () => {
    const risky = '4nudep46jxo3zfFX17dtVGDSrw2PGGHuVioxXLbypump'
    const cg = stubCg({
      walletPnl: async () => pnl,
      walletTrades: history({ 0: trades, 2: { oldest: '2026-09-20T00:00:00Z', more: false } }),
      walletBalances: async () => balances,
      // The biggest holding has both authorities and no pool: 100 - 25 - 20 - 20 = 35, High risk. The rest are clean.
      tokenInfo: async (mint) => info(mint === risky ? { mintAuthority: true, freezeAuthority: true } : {}),
      topHolders: async () => [],
      tokenPools: async (mint) =>
        mint === risky ? [] : [{ address: 'p', name: 'p', reserveUsd: 1_000_000, createdAt: '2026-01-01T00:00:00Z', h1Buys: 0, h1Sells: 0 }],
    })
    const card = await walletCard(cg, WALLET, NOW)
    expect(card).toMatchObject({ isNew: false, ageDays: 76, trades: 78, tradesAtLeast: false, missing: [] })
    expect(card.holdings!.highRiskTokens).toEqual([{ symbol: 'Jesus', mint: risky, score: 35 }])
    expect(card.holdings!.highRiskSharePct).toBe(92)
  })

  it('leaves a token out of the share when it cannot be scored', async () => {
    const cg = stubCg({ walletPnl: async () => pnl, walletTrades: history({ 0: trades }), walletBalances: async () => balances })
    const card = await walletCard(cg, WALLET, NOW)
    expect(card.holdings!.checkedUsd).toBeCloseTo(259.9, 0) // only SOL needs no lookup
    expect(card.holdings!.highRiskSharePct).toBe(0)
  })
})

describe('GET /api/wallet', () => {
  it('rejects something that is not a wallet', async () => {
    const res = await createApp(stubCg()).request('/api/wallet?address=hello')
    expect(res.status).toBe(400)
  })
})
