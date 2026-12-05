import { describe, expect, it } from 'vitest'
import { parseChart, parseHolders, parsePools, parseTokenInfo } from '../src/coingecko.js'
import { computeQuote, sevenDayRange } from '../src/quote.js'
import { REAL_USDT, fixture } from './helpers.js'

describe('computeQuote', () => {
  const base = { ref: REAL_USDT, amount: 100, priceUsd: 1, usdtUsd: 1, usdtNgn: 1500, chartNgn: null }

  it('mid is amount x price x naira rate, with a plus or minus 1.5% band', () => {
    const q = computeQuote(base)
    expect(q.ngnPerUsd).toBe(1500)
    expect(q.nairaMid).toBe(150_000)
    expect(q.band.low).toBeCloseTo(147_750)
    expect(q.band.high).toBeCloseTo(152_250)
    expect(q.source).toBe('CoinGecko')
  })

  it('derives USD to naira from Tether, not from an assumed $1 peg', () => {
    expect(computeQuote({ ...base, usdtUsd: 0.999, usdtNgn: 1356.28 }).ngnPerUsd).toBeCloseTo(1357.64, 1)
  })

  it('prices a token below $1 through the naira rate', () => {
    expect(computeQuote({ ...base, priceUsd: 0.002, amount: 1_000_000 }).nairaMid).toBeCloseTo(3_000_000)
  })

  it('sevenDay is null without chart data', () => {
    expect(computeQuote(base).sevenDay).toBeNull()
  })

  it('works from the real recorded 7-day Tether/NGN chart', () => {
    const chart = parseChart(fixture('tether-chart-ngn'))!
    const q = computeQuote({ ...base, usdtNgn: 1356.28, usdtUsd: 0.999102, chartNgn: chart })
    expect(chart.length).toBeGreaterThan(100)
    expect(q.sevenDay!.low).toBeLessThanOrEqual(q.sevenDay!.current)
    expect(q.sevenDay!.high).toBeGreaterThanOrEqual(q.sevenDay!.current)
    expect(q.sevenDay!.position).toBeGreaterThanOrEqual(0)
    expect(q.sevenDay!.position).toBeLessThanOrEqual(1)
  })
})

describe('sevenDayRange', () => {
  const pts = [1400, 1500, 1450].map((price, t) => ({ t, price }))
  it('places today within the range', () => {
    expect(sevenDayRange(pts, 1450)).toEqual({ low: 1400, high: 1500, current: 1450, position: 0.5 })
  })
  it('stretches the range if today is outside it', () => {
    expect(sevenDayRange(pts, 1550)).toMatchObject({ high: 1550, position: 1 })
  })
  it('handles a flat week', () => {
    expect(sevenDayRange([{ t: 0, price: 1500 }], 1500)!.position).toBe(0.5)
  })
})

describe('parsers on real recorded responses', () => {
  it('token info: coin id and authorities', () => {
    expect(parseTokenInfo(fixture('usdt-info'))).toMatchObject({ coinId: 'tether', symbol: 'USDT', mintAuthority: true, freezeAuthority: true })
    // The fake has no coin id, and CoinGecko reports no authority data for it (null, not false).
    expect(parseTokenInfo(fixture('fake-usdt-info'))).toMatchObject({ coinId: null, symbol: 'USDT', mintAuthority: null })
  })
  it('holders: percentages as numbers', () => {
    const h = parseHolders(fixture('usdt-holders'))!
    expect(h).toHaveLength(10)
    expect(h[0]!.percentage).toBeCloseTo(51.1094)
  })
  it('pools: liquidity, age and last-hour trades', () => {
    const p = parsePools(fixture('usdt-pools'))!
    expect(p[0]).toMatchObject({ name: 'USDT / USDC', reserveUsd: 1083245.5829, h1Buys: 2728, h1Sells: 3450 })
  })
  it('returns null for an unknown token', () => {
    expect(parseTokenInfo({ error: 'not found' })).toBeNull()
    expect(parsePools({})).toBeNull()
  })
})
