import { Keypair } from '@solana/web3.js'
import { expect, test } from 'vitest'
import { SKR_MINT, USDC_MINT, USDT_MINT, WSOL_MINT } from '../src/constants.js'
import { listHoldings } from '../src/holdings.js'
import { createApp } from '../src/routes.js'
import { sellability } from '../src/sellability.js'
import { stubCg } from './helpers.js'

const args = { mint: SKR_MINT, priceUsd: 1, topPoolUsd: 100_000 }

test('"can you sell it?" warns above 2% of the biggest pool and blocks above 10%', () => {
  expect(sellability({ ...args, amount: 1_000 })).toMatchObject({ level: 'ok' })
  expect(sellability({ ...args, amount: 2_001 })).toMatchObject({ level: 'warn' })
  expect(sellability({ ...args, amount: 10_001 })).toMatchObject({ level: 'block' })
  expect(sellability({ ...args, amount: 10_000 })).toMatchObject({ level: 'warn' })
})

test('"can you sell it?" skips official stablecoins and says so when there is no pool', () => {
  expect(sellability({ ...args, mint: USDT_MINT, amount: 1e9 })).toBeNull()
  expect(sellability({ ...args, topPoolUsd: null, amount: 5 })).toMatchObject({ level: 'unknown', share: null })
})

test('quote carries the sellability line for a non-stablecoin and not for USDT', async () => {
  const cg = stubCg({
    tokenPriceUsd: async () => 2,
    simplePrice: async () => ({ usd: 1, ngn: 1500 }),
    marketChart: async () => [],
    tokenPools: async () => [{ address: 'P', reserveUsd: 1000, createdAt: null, h1Buys: 0, h1Sells: 0 }] as never,
  })
  const app = createApp(cg)
  const big = (await (await app.request(`/api/quote?ref=${SKR_MINT}&amount=100`)).json()) as { sellability: { level: string } }
  expect(big.sellability.level).toBe('block')
  const usdt = (await (await app.request(`/api/quote?ref=${USDT_MINT}&amount=100`)).json()) as Record<string, unknown>
  expect(usdt.sellability).toBeUndefined()
})

test('holdings put USDT, USDC, SOL and SKR first and show SOL as wrapped SOL with a naira value', () => {
  const rows = listHoldings(
    [
      { mint: 'AAA', symbol: 'AAA', name: 'Big', native: false, valueUsd: 900 },
      { mint: SKR_MINT, symbol: 'SKR', name: 'Seeker', native: false, valueUsd: 5 },
      { mint: '11111111111111111111111111111111', symbol: 'SOL', native: true, valueUsd: 20, balance: 0.1 },
      { mint: USDC_MINT, symbol: 'USDC', name: 'USD Coin', native: false, valueUsd: 1 },
    ],
    1500,
  )
  expect(rows.map((r) => r.symbol)).toEqual(['USDC', 'SOL', 'SKR', 'AAA'])
  expect(rows[1]).toMatchObject({ mint: WSOL_MINT, name: 'Solana', valueNgn: 30_000, balance: 0.1 })
})

test('the holdings route needs a wallet address', async () => {
  const app = createApp(stubCg())
  expect((await app.request('/api/holdings?address=nope')).status).toBe(400)
  const ok = createApp(stubCg({ walletBalances: async () => ({ totalUsd: 1, holdings: [] }), simplePrice: async () => ({ usd: 1, ngn: 1500 }) }))
  const res = await ok.request(`/api/holdings?address=${Keypair.generate().publicKey.toBase58()}`)
  expect(res.status).toBe(200)
})

test('SOL gets its own 7-day naira range, from the solana chart', async () => {
  const asked: string[] = []
  const cg = stubCg({
    tokenPriceUsd: async () => 100,
    simplePrice: async () => ({ usd: 1, ngn: 1500 }),
    marketChart: async (id: string) => {
      asked.push(id)
      return [{ t: 1, price: 140_000 }, { t: 2, price: 160_000 }]
    },
    tokenPools: async () => [{ address: 'P', reserveUsd: 1e9, createdAt: null, h1Buys: 0, h1Sells: 0 }] as never,
  })
  const q = (await (await createApp(cg).request(`/api/quote?ref=${WSOL_MINT}&amount=1`)).json()) as { sevenDayUnit?: string; sevenDay: { low: number; high: number } | null }
  expect(asked).toEqual(['solana'])
  expect(q.sevenDayUnit).toBe('token')
  expect(q.sevenDay).toMatchObject({ low: 140_000, high: 160_000 })
})
