import { Keypair } from '@solana/web3.js'
import { describe, expect, test } from 'vitest'
import type { BlinkChain } from '../src/blink-chain.js'
import { USDT_MINT } from '../src/constants.js'
import { createApp } from '../src/routes.js'
import { stubCg } from './helpers.js'

const key = () => Keypair.generate().publicKey.toBase58()
const PDA = key()
const BUYER = key()
const SELLER = key()
const NOW = 1_800_000_000_000
const base = (over = {}) => ({
  address: PDA, seller: SELLER, buyer: BUYER, mint: key(), amount: 25_000_000n, expiryTs: NOW / 1000 + 1800, ...over,
})

function app(chain: Partial<BlinkChain> = {}) {
  const full: BlinkChain = {
    readTrade: async () => base(),
    readEnding: async () => null,
    readMemo: async () => `handshake:v1;ref=${USDT_MINT};ngn=1350.5`,
    buildCancel: async () => 'BASE64TX',
    ...chain,
  }
  return createApp(
    stubCg({
      tokenInfo: async () => ({ address: USDT_MINT, name: 'Tether', symbol: 'USDT', decimals: 6, coinId: 'tether', mintAuthority: false, freezeAuthority: false, holders: 1, gtVerified: true }),
      tokenPriceUsd: async () => 1,
      simplePrice: async () => ({ usd: 1, ngn: 1360 }),
    }),
    { blink: { chain: full, now: () => NOW }, now: () => NOW },
  )
}
const get = (a: ReturnType<typeof app>, path: string, headers: Record<string, string> = {}) => a.request(path, { headers })

describe('trade Blink', () => {
  test('a Blink client gets the Action with the trade card, CORS and both buttons', async () => {
    const res = await get(app(), `/api/actions/trade/${PDA}`, { accept: '*/*' })
    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    const body = (await res.json()) as { title: string; description: string; icon: string; links: { actions: { type: string; label: string; href: string }[] } }
    expect(body.title).toBe('25 USDT locked for you')
    expect(body.description).toContain('₦33,763')
    expect(body.description).toContain('Data provided by CoinGecko')
    expect(body.icon).toMatch(/\/image\.png$/)
    expect(body.links.actions.map((a) => a.label)).toEqual(['Open in Handshake', 'Cancel trade'])
    expect(body.links.actions[1]!.href).toMatch(/\/cancel$/)
  })

  test('WhatsApp and browsers get a page with Open Graph tags; the same URL', async () => {
    for (const headers of [{ 'user-agent': 'WhatsApp/2.24 A' }, { accept: 'text/html,application/xhtml+xml' }] as Record<string, string>[]) {
      const res = await get(app(), `/api/actions/trade/${PDA}`, headers)
      expect(res.headers.get('content-type')).toContain('text/html')
      const html = await res.text()
      expect(html).toContain('property="og:title" content="25 USDT locked for you"')
      expect(html).toContain('property="og:image"')
      expect(html).toContain('Data provided by CoinGecko')
      expect(html).toContain(`handshake://trade/${PDA}`)
    }
  })

  test('the preview image is a PNG', async () => {
    const res = await get(app(), `/api/actions/trade/${PDA}/image.png`)
    expect(res.headers.get('content-type')).toBe('image/png')
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
  })

  test('an unknown trade is a 404 with a plain message', async () => {
    const res = await get(app({ readTrade: async () => null, readEnding: async () => null }), `/api/actions/trade/${PDA}`)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ message: 'We can’t find this trade.' })
    expect((await get(app(), '/api/actions/trade/not-an-address')).status).toBe(404)
  })

  test('only the buyer can get a cancel transaction', async () => {
    const post = (a: ReturnType<typeof app>, account: unknown) =>
      a.request(`/api/actions/trade/${PDA}/cancel`, { method: 'POST', body: JSON.stringify({ account }), headers: { 'content-type': 'application/json' } })
    const a = app()
    const stranger = await post(a, key())
    expect(stranger.status).toBe(403)
    expect(((await stranger.json()) as { message: string }).message).toMatch(/Only the buyer/)
    expect((await post(a, 'nope')).status).toBe(400)
    const buyer = await post(app(), BUYER)
    expect(buyer.status).toBe(200)
    expect(await buyer.json()).toMatchObject({ type: 'transaction', transaction: 'BASE64TX' })
  })

  test('a finished trade is shown as finished and cannot be cancelled', async () => {
    const closed = app({ readTrade: async () => null, readEnding: async () => 'released' })
    const res = await get(closed, `/api/actions/trade/${PDA}`)
    const body = (await res.json()) as { title: string; disabled?: boolean; links: { actions: { label: string }[] } }
    expect(body.title).toBe('Trade finished')
    expect(body.disabled).toBe(true)
    expect(body.links.actions.map((x) => x.label)).toEqual(['Open in Handshake'])
    const cancel = await closed.request(`/api/actions/trade/${PDA}/cancel`, { method: 'POST', body: JSON.stringify({ account: BUYER }) })
    expect(cancel.status).toBe(409)
  })

  test('preflight and actions.json answer with CORS', async () => {
    const a = app()
    const pre = await a.request(`/api/actions/trade/${PDA}`, { method: 'OPTIONS' })
    expect(pre.status).toBe(204)
    expect(pre.headers.get('access-control-allow-headers')).toContain('Content-Type')
    expect(pre.headers.get('access-control-allow-headers')).toContain('X-Accept-Blockchain-Ids')
    expect(pre.headers.get('x-blockchain-ids')).toBe('solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1')
    const rules = await a.request('/actions.json')
    expect(rules.headers.get('access-control-allow-origin')).toBe('*')
    expect(rules.headers.get('access-control-expose-headers')).toBe('X-Action-Version, X-Blockchain-Ids')
    expect(await rules.json()).toEqual({ rules: [{ pathPattern: '/api/actions/trade/*', apiPath: '/api/actions/trade/*' }] })
  })
})
