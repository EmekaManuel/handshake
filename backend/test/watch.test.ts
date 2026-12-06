import { describe, expect, it } from 'vitest'
import { createApp } from '../src/routes.js'
import { parseHolders, parsePool } from '../src/coingecko.js'
import { USDC_MINT, USDT_MINT, WSOL_MINT } from '../src/constants.js'
import { buildBaseline } from '../src/risk.js'
import type { Baseline, Holder, Pool } from '../src/types.js'
import { evaluateWatch, runWatch, type WatchInputs } from '../src/watch.js'
import { fixture, info, stubCg } from './helpers.js'

const MINT = '4nudep46jxo3zfFX17dtVGDSrw2PGGHuVioxXLbypump'
const holders = parseHolders(fixture('longtail-holders'))!
const pool = parsePool(fixture('longtail-pool'))!
const LOCKED = new Date('2026-12-05T12:00:00Z')
const LATER = new Date('2026-12-05T12:04:00Z')

const baseline = (mint = MINT): Baseline =>
  buildBaseline({ mint, priceUsd: 1, info: info(), holders, pools: [pool], now: LOCKED })

/** Everything exactly as it was at lock. */
const unchanged = (over: Partial<WatchInputs> = {}): WatchInputs => ({
  mint: MINT,
  baseline: baseline(),
  agreedNgnPerToken: 1000,
  priceUsd: 1,
  ngnPerUsd: 1000,
  info: info(),
  holders,
  pool,
  now: LATER,
  ...over,
})

const types = (input: WatchInputs) => evaluateWatch(input).alarms.map((a) => a.type)
const withHolder = (index: number, factor: number): Holder[] =>
  holders.map((h, i) => (i === index ? { ...h, amount: h.amount * factor } : h))
const withReserve = (factor: number): Pool => ({ ...pool, reserveUsd: pool.reserveUsd * factor })

describe('recorded fixtures', () => {
  it('keeps the liquidity pool label on holders and in the baseline', () => {
    expect(holders[0]!.label).toBe('LP')
    expect(baseline().topHolders[0]!.label).toBe('LP')
    expect(pool.reserveUsd).toBeGreaterThan(0)
  })
})

describe('watchdog rules', () => {
  it('is quiet when nothing changed', () => {
    const result = evaluateWatch(unchanged())
    expect(result.alarms).toEqual([])
    expect(result.missing).toEqual([])
    expect(result.snapshot).toMatchObject({ priceChangePct: 0, liquidity: { changePct: 0 }, holders: { worstDropPct: 0 } })
  })

  it.each([
    [1.03, true],
    [0.97, true],
    [1.029, false],
    [0.971, false],
  ])('PRICE_MOVE at %s of the agreed rate: %s', (factor, fires) => {
    expect(types(unchanged({ priceUsd: factor })).includes('PRICE_MOVE')).toBe(fires)
  })

  it('measures the price move in naira, so a naira move alone fires', () => {
    const result = evaluateWatch(unchanged({ ngnPerUsd: 1050 }))
    expect(result.alarms.map((a) => a.type)).toEqual(['PRICE_MOVE'])
    expect(result.alarms[0]!.message).toBe('Price is 5% above the agreed rate: ₦1,050.00 now, ₦1,000.00 agreed.')
  })

  it('LIQUIDITY_PULLED from a 30% drop, with how fast it happened', () => {
    expect(types(unchanged({ pool: withReserve(0.71) }))).toEqual([])
    expect(types(unchanged({ pool: withReserve(0.7) }))).toEqual(['LIQUIDITY_PULLED'])
    expect(evaluateWatch(unchanged({ pool: withReserve(0.18) })).alarms[0]!.message).toBe('Liquidity down 82% in 4 minutes.')
  })

  it('WHALE_SELLING from a 10% drop in a top holder', () => {
    expect(types(unchanged({ holders: withHolder(3, 0.91) }))).toEqual([])
    expect(types(unchanged({ holders: withHolder(3, 0.9) }))).toEqual(['WHALE_SELLING'])
    expect(evaluateWatch(unchanged({ holders: withHolder(3, 0.5) })).alarms[0]!.message).toContain('down 50%')
  })

  it('wrapped SOL ignores the big-holder list: no whale alarm, and it is not a missing check', () => {
    const sol = { mint: WSOL_MINT, baseline: baseline(WSOL_MINT) }
    const r = evaluateWatch(unchanged({ ...sol, holders: withHolder(3, 0.3) }))
    expect(r.alarms).toEqual([])
    expect(r.missing).toEqual([])
    expect(r.snapshot).toMatchObject({ holders: null, holdersIgnored: true })
    // Price and liquidity are still judged.
    expect(types(unchanged({ ...sol, pool: withReserve(0.1) }))).toEqual(['LIQUIDITY_PULLED'])
  })

  it('ignores the liquidity pool account shrinking', () => {
    expect(types(unchanged({ holders: withHolder(0, 0.2) }))).toEqual([])
  })

  it('counts a holder who fell off the list when what is left proves the drop', () => {
    const gone = holders.filter((_, i) => i !== 1) // the biggest non-pool holder vanishes
    expect(types(unchanged({ holders: gone }))).toEqual(['WHALE_SELLING'])
  })

  it('does not accuse a holder who fell off the list when it proves nothing', () => {
    const topTen = holders.slice(0, 10)
    const crowdedOut = topTen.slice(0, 9) // the smallest of the ten is missing and nothing smaller is listed
    const result = evaluateWatch(unchanged({ holders: crowdedOut }))
    expect(result.alarms).toEqual([])
    expect(result.snapshot.holders).toMatchObject({ unseen: 1 })
  })

  it('AUTHORITY_CHANGED when an authority differs either way', () => {
    expect(types(unchanged({ info: info({ mintAuthority: true }) }))).toEqual(['AUTHORITY_CHANGED'])
    const revoked = unchanged({ baseline: { ...baseline(), freezeAuthority: true } })
    expect(evaluateWatch(revoked).alarms[0]!.message).toBe('The freeze authority was revoked in 4 minutes.')
  })

  it('raises nothing for signals it could not read, and says which', () => {
    const result = evaluateWatch(unchanged({ info: info({ mintAuthority: null, freezeAuthority: null }), holders: null, pool: null }))
    expect(result.alarms).toEqual([])
    expect(result.missing).toEqual(['LIQUIDITY_PULLED', 'WHALE_SELLING', 'AUTHORITY_CHANGED'])
  })

  it.each([USDT_MINT, USDC_MINT])('watches only the naira price for the official stablecoin %s', (mint) => {
    const everythingWrong = unchanged({
      mint,
      baseline: baseline(mint),
      info: info({ mintAuthority: true, freezeAuthority: true }),
      holders: withHolder(3, 0.1),
      pool: withReserve(0.01),
    })
    expect(evaluateWatch(everythingWrong)).toMatchObject({ alarms: [], missing: [] })
    expect(types({ ...everythingWrong, ngnPerUsd: 960 })).toEqual(['PRICE_MOVE'])
  })
})

describe('runWatch', () => {
  const cg = (over = {}) =>
    stubCg({
      tokenPriceUsd: async () => 1,
      simplePrice: async () => ({ usd: 1, ngn: 1000 }),
      tokenInfo: async () => info(),
      topHolders: async () => holders,
      tokenPools: async () => [pool],
      ...over,
    })
  const args = { mint: MINT, baseline: baseline(), agreedNgnPerToken: 1000, referenceCoinId: 'tether', now: LATER }

  it('asks for the baseline pool by address when it fell off the token’s list', async () => {
    const result = await runWatch(cg({ tokenPools: async () => [], pool: async () => withReserve(0.1) }), args)
    expect(result!.alarms.map((a) => a.type)).toEqual(['LIQUIDITY_PULLED'])
  })

  it('keeps judging the price when another endpoint fails', async () => {
    const failing = async () => {
      throw new Error('down')
    }
    const result = await runWatch(cg({ topHolders: failing, tokenInfo: failing, tokenPriceUsd: async () => 2 }), args)
    expect(result!.alarms.map((a) => a.type)).toEqual(['PRICE_MOVE'])
    expect(result!.missing).toEqual(['WHALE_SELLING', 'AUTHORITY_CHANGED'])
  })

  it('does not fetch holders for wrapped SOL', async () => {
    const never = async (): Promise<never> => {
      throw new Error('should not be called')
    }
    const result = await runWatch(cg({ topHolders: never }), { ...args, mint: WSOL_MINT, baseline: baseline(WSOL_MINT) })
    expect(result!.snapshot.holdersIgnored).toBe(true)
    expect(result!.missing).not.toContain('WHALE_SELLING')
  })

  it('does not fetch holders or pools for a stablecoin', async () => {
    const never = async (): Promise<never> => {
      throw new Error('should not be called')
    }
    const result = await runWatch(cg({ topHolders: never, tokenInfo: never, tokenPools: never, pool: never }), {
      ...args,
      mint: USDT_MINT,
      baseline: baseline(USDT_MINT),
    })
    expect(result).toMatchObject({ alarms: [], missing: [] })
  })
})

describe('POST /api/watch', () => {
  const app = createApp(
    stubCg({ tokenPriceUsd: async () => 1, simplePrice: async () => ({ usd: 1, ngn: 1100 }), tokenPools: async () => [pool] }),
  )
  const post = (body: unknown) => app.request('/api/watch', { method: 'POST', body: JSON.stringify(body) })
  const good = { ref: MINT, baseline: baseline(), agreedNgnPerToken: 1000 }

  it('returns a snapshot and alarms', async () => {
    const res = await post(good)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { snapshot: { ngnPerToken: number }; alarms: { type: string }[]; source: string }
    expect(body.snapshot.ngnPerToken).toBe(1100)
    expect(body.alarms.map((a) => a.type)).toEqual(['PRICE_MOVE'])
    expect(body.source).toBe('CoinGecko')
  })

  it.each([
    ['BAD_REF', { ...good, ref: 'nope' }],
    ['BAD_RATE', { ...good, agreedNgnPerToken: 0 }],
    ['BAD_BASELINE', { ...good, baseline: undefined }],
    ['BAD_BASELINE', { ...good, baseline: baseline(USDT_MINT) }],
    ['BAD_BASELINE', { ...good, baseline: { ...baseline(), topPool: { address: '../x', reserveUsd: 1 } } }],
  ])('rejects with %s', async (code, body) => {
    const res = await post(body)
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(code)
  })
})
