import { Keypair } from '@solana/web3.js'
import { expect, test, vi } from 'vitest'
import { SKR_COIN_ID, SKR_MINT, USDT_MINT } from '../src/constants.js'
import type { ChainTrade } from '../src/escrow.js'
import { createApp } from '../src/routes.js'
import { verifyMint } from '../src/verify.js'
import { widgetTrade } from '../src/widget.js'
import { stubCg } from './helpers.js'

const DAY = 86_400_000
const NOW = 1_800_000_000_000
const address = Keypair.generate().publicKey.toBase58()

test('serves a 60-second cached USDT market snapshot with a correctly dated 24-hour change', async () => {
  let now = NOW
  const simplePrice = vi.fn(async () => ({ ngn: 1500 }))
  const marketChart = vi.fn(async () => [
    { t: NOW - 6 * DAY, price: 1600 },
    { t: NOW - DAY, price: 1250 },
    { t: NOW - 10_000, price: 1480 },
  ])
  const app = createApp(stubCg({ simplePrice, marketChart }), { now: () => now })
  const first = await app.request('/api/widget')
  expect(first.status).toBe(200)
  expect(first.headers.get('cache-control')).toContain('max-age=60')
  const body = await first.json() as { change24h: number }
  expect(body).toMatchObject({
    ngnPerUsdt: 1500, sevenDay: { low: 1250, high: 1600, current: 1500 }, attribution: 'Data provided by CoinGecko',
    updatedAt: new Date(NOW).toISOString(), trade: null,
  })
  expect(body.change24h).toBeCloseTo(20)
  expect(marketChart).toHaveBeenCalledWith('tether', 'ngn', 7)
  now += 59_999
  await app.request('/api/widget')
  expect(simplePrice).toHaveBeenCalledTimes(1)
  now++
  await app.request('/api/widget')
  expect(simplePrice).toHaveBeenCalledTimes(2)
})

test('returns the latest verdict only while the trade remains locked and skips the market cache for trade status', async () => {
  const checkedAt = new Date(NOW).toISOString()
  const verdict = { checkedAt, alarms: [], missing: [] }
  let account: ChainTrade | null = {
    address, seller: address, buyer: address, mint: USDT_MINT, amount: 25_000_000n, expiryTs: NOW / 1000 + 300,
  }
  const readTrade = async () => account
  expect(await widgetTrade(address, NOW, readTrade, async () => verdict)).toEqual({ address, status: 'locked', verdict })
  expect(await widgetTrade(address, NOW + 301_000, readTrade, async () => verdict))
    .toMatchObject({ status: 'expired', verdict: null })
  const app = createApp(stubCg({ simplePrice: async () => ({ ngn: 1500 }) }), { now: () => NOW, widgetTradeReader: readTrade })
  expect((await app.request('/api/widget?trade=invalid')).status).toBe(400)
  const before = await app.request(`/api/widget?trade=${address}`)
  expect(before.headers.get('cache-control')).toBe('no-store')
  expect(await before.json()).toMatchObject({ trade: { status: 'locked' }, change24h: null })
  account = null
  expect(await (await app.request(`/api/widget?trade=${address}`)).json()).toMatchObject({ trade: { status: 'closed', verdict: null } })
  expect(await widgetTrade(address, NOW, async () => { throw new Error('RPC unavailable') }))
    .toMatchObject({ status: 'unavailable' })
})

test('verifies SKR against the actual listing and prices its own naira chart', async () => {
  const marketChart = vi.fn(async () => [{ t: NOW - DAY, price: 12 }, { t: NOW, price: 17 }])
  const quoteClient = stubCg({
    simplePrice: async () => ({ usd: 1, ngn: 1500 }),
    tokenPriceUsd: async () => 0.01,
    marketChart,
  })
  const readCoin = (mint: string) => ({ id: SKR_COIN_ID, name: 'Seeker', symbol: 'skr', solanaMint: mint })
  expect(await verifyMint(stubCg({ coinDetail: async () => readCoin(SKR_MINT) }), SKR_MINT))
    .toMatchObject({ status: 'VERIFIED', officialMint: SKR_MINT })
  expect(await verifyMint(stubCg({ coinDetail: async () => readCoin(USDT_MINT) }), SKR_MINT))
    .toMatchObject({ status: 'UNLISTED' })
  const response = await createApp(quoteClient).request(`/api/quote?ref=${SKR_MINT}&amount=25`)
  expect(response.status).toBe(200)
  expect(marketChart).toHaveBeenCalledWith(SKR_COIN_ID, 'ngn', 7)
  expect(await response.json()).toMatchObject({
    ngnPerToken: 15, nairaMid: 375, sevenDayUnit: 'token', sevenDay: { low: 12, high: 17, current: 15 },
  })
})
