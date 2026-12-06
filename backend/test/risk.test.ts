import { describe, expect, it } from 'vitest'
import { createApp } from '../src/routes.js'
import { parseHolders, parsePools, parseTokenInfo } from '../src/coingecko.js'
import { USDC_MINT, WSOL_MINT } from '../src/constants.js'
import { buildBaseline, levelFor, scoreRisk } from '../src/risk.js'
import type { Holder, Pool } from '../src/types.js'
import { FAKE_USDT, LONG_TAIL, REAL_USDT, fixture, info, stubCg } from './helpers.js'

const NOW = new Date('2026-12-05T12:00:00Z')

const pool = (over: Partial<Pool> = {}): Pool => ({
  address: 'Pool1111111111111111111111111111111111111111',
  name: 'SOME / SOL',
  reserveUsd: 500_000,
  createdAt: '2026-01-01T00:00:00Z',
  h1Buys: 50,
  h1Sells: 50,
  ...over,
})
const holders = (pcts: number[]): Holder[] => pcts.map((p, i) => ({ address: `H${i}`, percentage: p, amount: p * 1000 }))

const run = (over: Partial<Parameters<typeof scoreRisk>[0]> = {}) =>
  scoreRisk({ mint: LONG_TAIL, info: info(), holders: holders([5, 4, 3]), pools: [pool()], now: NOW, ...over })

describe('scoreRisk', () => {
  it('wrapped SOL skips holder concentration, pool age and sell share, but keeps liquidity', () => {
    const young = pool({ createdAt: '2026-12-03T12:00:00Z', h1Buys: 5, h1Sells: 45 })
    expect(run({ mint: WSOL_MINT, holders: holders([40, 25]), pools: [young] })).toMatchObject({ score: 100, level: 'Low', reasons: [] })
    expect(run({ mint: WSOL_MINT, pools: [pool({ reserveUsd: 12_000 })] }).score).toBe(80)
  })

  it('a clean token scores 100 / Low with no reasons', () => {
    expect(run()).toMatchObject({ score: 100, level: 'Low', reasons: [], missing: [] })
  })

  it.each<[string, Partial<Parameters<typeof scoreRisk>[0]>, number, string]>([
    ['mint authority', { info: info({ mintAuthority: true }) }, 75, 'mint'],
    ['freeze authority', { info: info({ freezeAuthority: true }) }, 80, 'freeze'],
    ['top-10 holders over 50%', { holders: holders([30, 25]) }, 80, '55%'],
    ['liquidity under $50k', { pools: [pool({ reserveUsd: 12_000 })] }, 80, '$12,000'],
    ['pool younger than 7 days', { pools: [pool({ createdAt: '2026-12-03T12:00:00Z' })] }, 90, '2 days'],
    ['sells over 70% of last-hour trades', { pools: [pool({ h1Buys: 10, h1Sells: 40 })] }, 90, '80%'],
  ])('%s', (_name, over, score, text) => {
    const r = run(over)
    expect(r.score).toBe(score)
    expect(r.reasons).toHaveLength(1)
    expect(r.reasons[0]).toContain(text)
  })

  it('boundaries: exactly 50% holders, $50k liquidity, 7 days and 70% sells are not penalised', () => {
    const r = run({
      holders: holders([30, 20]),
      pools: [pool({ reserveUsd: 50_000, createdAt: '2026-11-28T12:00:00Z', h1Buys: 30, h1Sells: 70 })],
    })
    // 70 of 100 sells is exactly 70%, not "more than"
    expect(r.score).toBe(100)
  })

  it('sell share is ignored when there are too few trades to mean anything', () => {
    expect(run({ pools: [pool({ h1Buys: 0, h1Sells: 5 })] }).score).toBe(100)
  })

  it('stacks every deduction and floors at 0', () => {
    const r = run({
      info: info({ mintAuthority: true, freezeAuthority: true }),
      holders: holders([60]),
      pools: [pool({ reserveUsd: 1000, createdAt: '2026-12-05T00:00:00Z', h1Buys: 1, h1Sells: 99 })],
    })
    expect(r.score).toBe(0) // 100 - 25 - 20 - 20 - 20 - 10 - 10 = -5, floored
    expect(r.level).toBe('High')
    expect(r.reasons).toHaveLength(6)
  })

  it('no pool at all counts as no liquidity', () => {
    const r = run({ pools: [] })
    expect(r.score).toBe(80)
    expect(r.reasons[0]).toContain('no trading pool')
  })

  it('missing data is listed, not scored', () => {
    const r = run({ holders: null, info: info({ mintAuthority: null }) })
    expect(r.score).toBe(100)
    expect(r.missing).toEqual(['mint authority', 'top holders'])
  })

  it('gives no score when none of the checks could run', () => {
    expect(run({ info: null, holders: null, pools: null })).toMatchObject({
      score: null,
      level: 'Unknown',
      reasons: [],
      missing: ['token info', 'top holders', 'pools'],
    })
    expect(run({ info: info({ mintAuthority: null, freezeAuthority: null }), holders: [], pools: null }).score).toBeNull()
    // A stablecoin is only checked on liquidity, so without pools there is nothing left, whatever else came back.
    expect(scoreRisk({ mint: REAL_USDT, info: info(), holders: holders([5]), pools: null, now: NOW })).toMatchObject({
      score: null,
      level: 'Unknown',
    })
  })

  it.each<[string, Partial<Parameters<typeof scoreRisk>[0]>]>([
    ['pools', { info: null, holders: null }],
    ['one authority', { info: info({ mintAuthority: null }), holders: null, pools: null }],
    ['top holders', { info: null, pools: null }],
  ])('scores when only %s could be checked, and lists the rest as missing', (_name, over) => {
    const r = run(over)
    expect(r.score).toBe(100)
    expect(r.missing.length).toBeGreaterThan(0)
  })

  it('official USDT skips everything except liquidity, even with scary authorities and holders', () => {
    const r = scoreRisk({
      mint: REAL_USDT,
      info: parseTokenInfo(fixture('usdt-info')), // mint and freeze authority are both "yes"
      holders: parseHolders(fixture('usdt-holders')), // top holder owns 51%
      pools: parsePools(fixture('usdt-pools')), // deep liquidity
      now: NOW,
    })
    expect(r).toMatchObject({ score: 100, level: 'Low', reasons: [] })
  })

  it('official USDC is also treated as a stablecoin, but a thin pool still counts', () => {
    const r = scoreRisk({ mint: USDC_MINT, info: info({ mintAuthority: true }), holders: null, pools: [pool({ reserveUsd: 9000 })], now: NOW })
    expect(r.score).toBe(80)
    expect(r.deductions.map((d) => d.code)).toEqual(['LOW_LIQUIDITY'])
  })

  it('a fake USDT gets full scoring: it is matched by mint, not by symbol', () => {
    const r = scoreRisk({
      mint: FAKE_USDT,
      info: parseTokenInfo(fixture('fake-usdt-info')),
      holders: null,
      pools: parsePools(fixture('fake-usdt-pools')),
      now: NOW,
    })
    expect(r.deductions.map((d) => d.code)).toContain('LOW_LIQUIDITY') // about $36k in its top pool
    expect(r.score!).toBeLessThan(100)
  })
})

describe('GET /api/risk', () => {
  it('does not call an address CoinGecko knows nothing about low risk', async () => {
    const res = await createApp(stubCg()).request(`/api/risk?ref=${LONG_TAIL}`)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ score: null, level: 'Unknown', baseline: { mint: LONG_TAIL, topPool: null } })
  })
})

describe('levelFor', () => {
  it.each([
    [100, 'Low'],
    [70, 'Low'],
    [69, 'Medium'],
    [40, 'Medium'],
    [39, 'High'],
    [0, 'High'],
  ] as const)('%i is %s', (score, level) => expect(levelFor(score)).toBe(level))
})

describe('buildBaseline', () => {
  it('captures price, authorities, top pool and the top 10 holders', () => {
    const b = buildBaseline({
      mint: LONG_TAIL,
      priceUsd: 0.5,
      info: info({ mintAuthority: true }),
      holders: holders(Array.from({ length: 12 }, () => 1)),
      pools: [pool({ address: 'P1', reserveUsd: 123 })],
      now: NOW,
    })
    expect(b).toMatchObject({ mint: LONG_TAIL, isStable: false, priceUsd: 0.5, mintAuthority: true, freezeAuthority: false, topPool: { address: 'P1', reserveUsd: 123 } })
    expect(b.topHolders).toHaveLength(10)
    expect(b.takenAt).toBe(NOW.toISOString())
  })

  it('marks official stablecoins', () => {
    expect(buildBaseline({ mint: REAL_USDT, priceUsd: 1, info: null, holders: null, pools: null }).isStable).toBe(true)
  })
})
