import { readFileSync } from 'node:fs'
import { Keypair, PublicKey } from '@solana/web3.js'
import nacl from 'tweetnacl'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/routes.js'
import { USDT_MINT } from '../src/constants.js'
import type { ChainTrade, PracticeChain } from '../src/escrow.js'
import { encodeReleasePayload, releaseMessage } from '../src/release-qr.js'
import { info, stubCg } from './helpers.js'

const now = 1_800_000_000
const sent = { signature: 'test-signature', confirmed: true }

function setup() {
  const bot = Keypair.generate().publicKey
  const buyer = Keypair.generate()
  const [tradeAddress] = PublicKey.findProgramAddressSync([Buffer.from('trade')], bot)
  const trade: ChainTrade = {
    address: tradeAddress.toBase58(),
    seller: bot.toBase58(),
    buyer: buyer.publicKey.toBase58(),
    mint: Keypair.generate().publicKey.toBase58(),
    amount: 25_000_000n,
    expiryTs: now + 1800,
  }
  const chain = {
    bot: trade.seller,
    openTrades: vi.fn<PracticeChain['openTrades']>().mockResolvedValue([]),
    fetchTrade: vi.fn<PracticeChain['fetchTrade']>().mockResolvedValue(trade),
    lock: vi.fn<PracticeChain['lock']>().mockResolvedValue({ ...sent, trade: trade.address }),
    release: vi.fn<PracticeChain['release']>().mockResolvedValue(sent),
    reclaim: vi.fn<PracticeChain['reclaim']>().mockResolvedValue(sent),
  }
  const cg = stubCg({
    tokenInfo: async () => info({ address: USDT_MINT, coinId: 'tether' }),
    coinDetail: async () => ({ id: 'tether', name: 'Tether', symbol: 'usdt', solanaMint: USDT_MINT }),
    tokenPriceUsd: async () => 1,
    simplePrice: async () => ({ usd: 1, ngn: 1400 }),
  })
  const app = createApp(cg, { practice: chain, now: () => now * 1000 })
  const post = (route: 'start' | 'release', body: unknown) =>
    app.request(`/api/practice/${route}`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    })
  const payload = (signer: Keypair, ts = now, address = trade.address) =>
    encodeReleasePayload({
      trade: address,
      buyer: trade.buyer,
      ts,
      signature: nacl.sign.detached(releaseMessage(address, ts), signer.secretKey),
    })
  return { chain, cg, trade, buyer, post, payload }
}

describe('practice bot', () => {
  it('keeps the phone and bot signature checks identical', () => {
    const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
    expect(read('../src/release-qr.ts')).toBe(read('../../app/features/release/release-qr.ts'))
  })

  it('locks 25 hUSDT using the verified USDT quote, and reuses an open trade', async () => {
    const { chain, post, trade } = setup()
    const buyer = trade.buyer
    const first = await post('start', { buyer })
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ trade: trade.address, seller: trade.seller, husdt: 25, reused: false })
    expect(chain.lock).toHaveBeenCalledWith({
      buyer,
      amount: 25_000_000n,
      expirySecs: 1800,
      memo: `handshake:v1;ref=${USDT_MINT};ngn=1400.000000`,
    })
    chain.openTrades.mockResolvedValue([trade])
    const second = await post('start', { buyer })
    expect(await second.json()).toMatchObject({ trade: trade.address, reused: true })
    expect(chain.lock).toHaveBeenCalledTimes(1)
  })

  it('does not lock for an unverified reference', async () => {
    const { cg, chain, post, trade } = setup()
    cg.tokenInfo = async () => null
    const result = await post('start', { buyer: trade.buyer })
    expect(result.status).toBe(502)
    expect(await result.json()).toMatchObject({ error: { code: 'UNVERIFIED_REFERENCE' } })
    expect(chain.lock).not.toHaveBeenCalled()
  })

  it('rate-limits concurrent locks and releases for the same buyer', async () => {
    const { chain, post, trade, buyer, payload } = setup()
    const locks = await Promise.all([post('start', { buyer: trade.buyer }), post('start', { buyer: trade.buyer })])
    expect(locks.map((res) => res.status).sort()).toEqual([200, 429])
    expect(chain.lock).toHaveBeenCalledTimes(1)

    const release = () => post('release', { trade: trade.address, qrPayload: payload(buyer) })
    const releases = await Promise.all([release(), release()])
    expect(releases.map((res) => res.status).sort()).toEqual([200, 429])
    expect(chain.release).toHaveBeenCalledExactlyOnceWith(trade)
  })

  it('refuses forged, expired and cross-trade codes, then accepts a valid buyer code', async () => {
    const { chain, post, trade, buyer, payload } = setup()
    const release = (qrPayload: string) => post('release', { trade: trade.address, qrPayload })
    for (const text of [
      payload(Keypair.generate()),
      payload(buyer, now - 121),
      payload(buyer, now, Keypair.generate().publicKey.toBase58()),
    ]) {
      expect((await release(text)).status).toBe(409)
    }
    expect(chain.release).not.toHaveBeenCalled()
    const valid = await release(payload(buyer))
    expect(valid.status).toBe(200)
    expect(await valid.json()).toMatchObject(sent)
    expect(chain.release).toHaveBeenCalledExactlyOnceWith(trade)
  })

  it('cannot release someone else’s trade or one that is already closed', async () => {
    const { chain, post, trade, buyer, payload } = setup()
    const body = { trade: trade.address, qrPayload: payload(buyer) }
    chain.fetchTrade.mockResolvedValueOnce({ ...trade, seller: Keypair.generate().publicKey.toBase58() })
    expect((await post('release', body)).status).toBe(404)
    chain.fetchTrade.mockResolvedValueOnce(null)
    expect((await post('release', body)).status).toBe(409)
    expect(chain.release).not.toHaveBeenCalled()
  })
})
