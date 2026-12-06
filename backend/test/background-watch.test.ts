import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { Keypair, PublicKey } from '@solana/web3.js'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import { afterEach, expect, test, vi } from 'vitest'
import { newAlarms } from '../src/background-watch.js'
import { watchMessage } from '../src/background-watch-routes.js'
import { USDT_MINT } from '../src/constants.js'
import type { ChainTrade } from '../src/escrow.js'
import { createExpoPush, type AlarmPush, type ExpoPush } from '../src/expo-push.js'
import { createApp } from '../src/routes.js'
import type { Baseline } from '../src/types.js'
import { createWatchStore, type Query, type WatchRole } from '../src/watch-store.js'
import { stubCg } from './helpers.js'

const MINUTE = 60_000
const START = 1_800_000_000_000
const buyer = Keypair.generate()
const seller = Keypair.generate()
const trade = PublicKey.findProgramAddressSync([Buffer.from('trade')], seller.publicKey)[0].toBase58()
const tokens = { buyer: 'ExpoPushToken[buyer-test-token]', seller: 'ExpoPushToken[seller-test-token]' }
const sqlite: DatabaseSync[] = []
const baseline: Baseline = {
  takenAt: new Date(START).toISOString(), mint: USDT_MINT, isStable: true, priceUsd: 1,
  mintAuthority: null, freezeAuthority: null, topPool: null, topHolders: [],
}

afterEach(() => sqlite.splice(0).forEach((db) => db.close()))

function setup() {
  const db = new DatabaseSync(':memory:')
  sqlite.push(db)
  db.exec(readFileSync(new URL('../cloudflare/watch-schema.sql', import.meta.url), 'utf8'))
  const query: Query = async <T>(sql: string, params: (string | number)[] = []) =>
    db.prepare(sql).all(...params.map(String)) as T[]
  const store = createWatchStore(query)
  let onChain: ChainTrade | null = {
    address: trade, seller: seller.publicKey.toBase58(), buyer: buyer.publicKey.toBase58(),
    mint: USDT_MINT, amount: 25_000_000n, expiryTs: START / 1000 + 3600,
  }
  const clock = { now: START, liveNgn: 1400 }
  const sent: AlarmPush[] = []
  const push: ExpoPush = {
    send: vi.fn(async (batch: AlarmPush[]) => batch.map((notification) => {
      sent.push(notification)
      return { status: 'accepted' as const, id: `receipt-${sent.length}` }
    })),
    receipts: vi.fn(async () => ({})),
  }
  const cg = stubCg({
    tokenPriceUsd: async () => 1,
    simplePrice: async () => ({ usd: 1, ngn: clock.liveNgn }),
  })
  const app = createApp(cg, {
    now: () => clock.now,
    backgroundWatch: { store, push, readTrade: async () => onChain, cronSecret: 'test-cron-secret' },
  })
  const post = (route: string, body: unknown, auth?: string) => app.request(`/api/watch/${route}`, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: auth }) },
  })
  const register = (role: WatchRole, replay?: string, signer = role === 'seller' ? seller : buyer) => {
    const pushToken = tokens[role]
    const signature = bs58.encode(nacl.sign.detached(watchMessage(trade, role, pushToken), signer.secretKey))
    return post('register', { trade, role, pushToken, baseline, agreedNgnPerToken: 1300, signature, replay })
  }
  return {
    store, clock, sent, push, register, post, close: () => { onChain = null },
    tick: () => post('tick', {}, 'Bearer test-cron-secret'),
  }
}

test('only the named wallet can register and rate limits survive across requests', async () => {
  const env = setup()
  expect((await env.register('buyer', undefined, seller)).status).toBe(403)
  for (let i = 0; i < 8; i++) expect((await env.register('buyer')).status).toBe(200)
  expect((await env.register('buyer')).status).toBe(429)
  expect((await env.register('seller')).status).toBe(200)
  env.clock.now += MINUTE
  expect((await env.register('buyer')).status).toBe(200)
  expect(await env.store.due(env.clock.now)).toHaveLength(2)
})

test('checks a live trade once for both roles and clears it on closure', async () => {
  const env = setup()
  expect((await env.post('tick', {})).status).toBe(401)
  await env.register('buyer')
  await env.register('seller')
  expect((await env.post('unregister', { trade })).status).toBe(409)
  expect(await (await env.tick()).json()).toMatchObject({ checked: 1, sent: 2, failed: 0 })
  expect(env.sent.map(({ to }) => to).sort()).toEqual(Object.values(tokens).sort())
  expect(env.sent.every(({ alarm }) => alarm.type === 'PRICE_MOVE')).toBe(true)
  expect(await env.store.latestVerdict(trade)).toMatchObject({ alarms: [{ type: 'PRICE_MOVE' }] })
  env.clock.now += MINUTE
  expect(await (await env.tick()).json()).toMatchObject({ checked: 1, sent: 0 })
  env.close()
  env.clock.now += MINUTE
  expect(await (await env.tick()).json()).toMatchObject({ checked: 1, sent: 0 })
  expect(await env.store.hasTrade(trade)).toBe(false)
  expect(await env.store.latestVerdict(trade)).toBeNull()
  expect((await env.post('unregister', { trade })).status).toBe(200)
})

test('requires five continuous minutes of clear data before re-arming', () => {
  const alarm = { type: 'PRICE_MOVE' as const, message: 'Price moved' }
  const triggered = { alarms: [alarm], missing: [] }
  const clear = { alarms: [], missing: [] }
  const first = newAlarms({}, triggered, START)
  expect(first.raised).toEqual([alarm])
  const cleared = newAlarms(first.state, clear, START + MINUTE)
  expect(newAlarms(cleared.state, triggered, START + 5 * MINUTE).raised).toEqual([])
  expect(newAlarms(cleared.state, triggered, START + 6 * MINUTE).raised).toEqual([alarm])
  const unknown = newAlarms(cleared.state, { alarms: [], missing: ['PRICE_MOVE'] }, START + 3 * MINUTE)
  expect(newAlarms(unknown.state, triggered, START + 8 * MINUTE).raised).toEqual([])
})

test('a scheduled replay rings only the requesting phone and only once', async () => {
  const env = setup()
  await env.register('buyer', 'libra-20250215')
  expect(await (await env.tick()).json()).toMatchObject({ checked: 0, sent: 0 })
  env.clock.now += 10_000
  expect(await (await env.tick()).json()).toMatchObject({ checked: 1, sent: 1 })
  expect(env.sent).toMatchObject([{ to: tokens.buyer, trade, demo: true, alarm: { type: 'LIQUIDITY_PULLED' } }])
  env.clock.now += MINUTE
  expect(await (await env.tick()).json()).toMatchObject({ checked: 0, sent: 0 })
})

test('removes a device reported as unregistered by an Expo receipt', async () => {
  const env = setup()
  await env.register('buyer')
  await env.tick()
  expect(await env.store.hasTrade(trade)).toBe(true)
  vi.mocked(env.push.receipts).mockResolvedValue({ 'receipt-1': 'unregistered' })
  env.clock.now += 15 * MINUTE
  await env.tick()
  expect(await env.store.hasTrade(trade)).toBe(false)
  expect(await env.store.dueReceipts(env.clock.now)).toEqual([])
})

test('only one scheduler can hold a lease at a time', async () => {
  const { store } = setup()
  const owner = await store.acquire(START)
  expect(owner).toBeTruthy()
  expect(await store.acquire(START + MINUTE)).toBeNull()
  await store.release(owner!)
  expect(await store.acquire(START + MINUTE)).toBeTruthy()
})

test('sends the high-priority Android channel and cold-start alarm fields to Expo', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json({ data: [{ status: 'ok', id: 'ticket' }] }))
  vi.stubGlobal('fetch', fetch)
  try {
    const timestamp = new Date(START).toISOString()
    const result = await createExpoPush().send([{
      to: tokens.buyer, trade, timestamp, demo: true, alarm: { type: 'LIQUIDITY_PULLED', message: 'Liquidity down' },
    }])
    expect(result).toEqual([{ status: 'accepted', id: 'ticket' }])
    const [url, request] = fetch.mock.calls[0]!
    expect(url).toBe('https://exp.host/--/api/v2/push/send')
    expect(JSON.parse(String(request?.body))).toMatchObject([{
      to: tokens.buyer, channelId: 'handshake-alarm', priority: 'high', sound: 'handshake_alarm.wav',
      title: 'Replay · Harder to sell',
      body: 'Buyers pulled money out. Check the deal before paying or sending coins.',
      data: { trade, alarmType: 'LIQUIDITY_PULLED', timestamp, message: 'Liquidity down', demo: true },
    }])
  } finally {
    vi.unstubAllGlobals()
  }
})
