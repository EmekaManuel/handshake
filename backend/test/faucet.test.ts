import { Keypair, PublicKey } from '@solana/web3.js'
import { describe, expect, it } from 'vitest'
import { createApp, type AppDeps } from '../src/routes.js'
import { createLimiter } from '../src/limiter.js'
import { isWalletAddress } from '../src/solana.js'
import type { CoinGecko } from '../src/types.js'

const wallet = () => Keypair.generate().publicKey.toBase58()
const claim = (app: ReturnType<typeof createApp>, body: unknown) =>
  app.request('/api/faucet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

function setup(over: { fail?: () => boolean } = {}) {
  const sent: string[] = []
  const clock = { t: 1_000_000 }
  const deps: AppDeps = {
    now: () => clock.t,
    faucet: {
      send: async (to) => {
        if (over.fail?.()) throw new Error('secret internal detail')
        sent.push(to)
        return { signature: 'sig', confirmed: true }
      },
    },
  }
  return { app: createApp({} as CoinGecko, deps), sent, clock }
}

describe('POST /api/faucet', () => {
  it('sends test funds to a wallet', async () => {
    const { app, sent } = setup()
    const a = wallet()
    const res = await claim(app, { address: a })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ signature: 'sig', confirmed: true, sol: 0.05, husdt: 100 })
    expect(sent).toEqual([a])
  })

  it('allows one claim per address per day', async () => {
    const { app, sent, clock } = setup()
    const a = wallet()
    await claim(app, { address: a })
    const second = await claim(app, { address: a })
    expect(second.status).toBe(429)
    expect(((await second.json()) as any).error.code).toBe('RATE_LIMITED')
    expect((await claim(app, { address: wallet() })).status).toBe(200) // another wallet is fine
    clock.t += 24 * 60 * 60 * 1000
    expect((await claim(app, { address: a })).status).toBe(200)
    expect(sent).toHaveLength(3)
  })

  it('a failed send does not use up the claim, and no internal detail leaks', async () => {
    let failing = true
    const { app } = setup({ fail: () => failing })
    const a = wallet()
    const res = await claim(app, { address: a })
    expect(res.status).toBe(502)
    expect(JSON.stringify(await res.json())).not.toContain('secret internal detail')
    failing = false
    expect((await claim(app, { address: a })).status).toBe(200)
  })

  it('rejects bad addresses, program-derived addresses and bad bodies', async () => {
    const { app, sent } = setup()
    const [pda] = PublicKey.findProgramAddressSync([Buffer.from('x')], Keypair.generate().publicKey)
    for (const body of [{ address: 'nope' }, { address: pda.toBase58() }, {}, null]) {
      expect((await claim(app, body)).status).toBe(400)
    }
    expect(sent).toEqual([])
  })

  it('says so when the faucet is not configured', async () => {
    expect((await claim(createApp({} as CoinGecko), { address: wallet() })).status).toBe(503)
  })
})

describe('createLimiter', () => {
  it('caps claims across all keys, then frees up as the window passes', () => {
    let t = 0
    const l = createLimiter({ perKeyWindowMs: 1000, totalMax: 2, totalWindowMs: 100, now: () => t })
    expect(l.take('a').ok).toBe(true)
    expect(l.take('b').ok).toBe(true)
    expect(l.take('c')).toMatchObject({ ok: false, reason: 'total' })
    t = 100
    expect(l.take('c').ok).toBe(true)
  })
})

describe('isWalletAddress', () => {
  it('accepts wallets only', () => {
    expect(isWalletAddress(wallet())).toBe(true)
    expect(isWalletAddress(42)).toBe(false)
    expect(isWalletAddress('0'.repeat(40))).toBe(false)
  })
})
