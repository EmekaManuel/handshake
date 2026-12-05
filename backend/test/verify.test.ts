import { describe, expect, it } from 'vitest'
import { parseCoinDetail, parseSearch, parseTokenInfo } from '../src/coingecko.js'
import { verifyMint } from '../src/verify.js'
import { FAKE_USDT, REAL_USDT, fakeCg, fixture, info } from './helpers.js'

// Built from real CoinGecko responses recorded on 5 Dec 2026.
const tether = parseCoinDetail(fixture('tether-coin'))!
const searchUsdt = parseSearch(fixture('search-usdt'))
const realInfo = parseTokenInfo(fixture('usdt-info'))!
const fakeInfo = parseTokenInfo(fixture('fake-usdt-info'))!

describe('verifyMint', () => {
  it('VERIFIED: CoinGecko links the mint to a coin and the coin lists the same mint', async () => {
    const cg = fakeCg({ info: { [REAL_USDT]: realInfo }, coins: { tether } })
    const r = await verifyMint(cg, REAL_USDT)
    expect(r).toMatchObject({ status: 'VERIFIED', coinId: 'tether', symbol: 'USDT', officialMint: REAL_USDT })
    expect(cg.searches).toEqual([]) // no search needed
  })

  it('IMPOSTER: same symbol, different Solana contract, and the message names the real mint', async () => {
    const cg = fakeCg({ info: { [FAKE_USDT]: fakeInfo }, coins: { tether }, search: { USDT: searchUsdt } })
    const r = await verifyMint(cg, FAKE_USDT)
    expect(r.status).toBe('IMPOSTER')
    expect(r.officialMint).toBe(REAL_USDT)
    expect(r.coinId).toBe('tether')
    expect(r.message).toBe('This is not the real USDT. The real one is Es9v…wNYB.')
  })

  it('IMPOSTER: catches names like "ERC20-USDT" by searching each word of the symbol', async () => {
    const mint = 'Fak3Fak3Fak3Fak3Fak3Fak3Fak3Fak3Fak3Fak3Fak3'
    const cg = fakeCg({
      info: { [mint]: info({ address: mint, name: 'USDT', symbol: 'ERC20-USDT' }) },
      coins: { tether },
      search: { USDT: searchUsdt },
    })
    const r = await verifyMint(cg, mint)
    expect(r.status).toBe('IMPOSTER')
    expect(cg.searches).toEqual(['ERC20-USDT', 'ERC20', 'USDT'])
  })

  it('IMPOSTER: ignores poorly ranked coins that share the symbol', async () => {
    const cg = fakeCg({
      info: { [FAKE_USDT]: fakeInfo },
      coins: { tether, evausdt: { id: 'evausdt', name: 'evaUSDT', symbol: 'evausdt', solanaMint: 'Other1111111111111111111111111111111111111' } },
      search: { USDT: [{ id: 'evausdt', name: 'evaUSDT', symbol: 'USDT', marketCapRank: 2055 }] },
    })
    expect((await verifyMint(cg, FAKE_USDT)).status).toBe('UNLISTED')
  })

  it('UNLISTED: CoinGecko knows the token but no well-ranked coin shares its symbol', async () => {
    const mint = 'Meme1111111111111111111111111111111111111111'
    const cg = fakeCg({ info: { [mint]: info({ address: mint, name: 'Zorp Cat', symbol: 'ZORP' }) } })
    const r = await verifyMint(cg, mint)
    expect(r).toMatchObject({ status: 'UNLISTED', coinId: null, officialMint: null, tokenSymbol: 'ZORP' })
    expect(r.message).toBe("CoinGecko doesn't list this token; trade at your own risk.")
  })

  it('UNLISTED: CoinGecko has no on-chain data for the mint at all', async () => {
    const r = await verifyMint(fakeCg({}), 'Nope1111111111111111111111111111111111111111')
    expect(r.status).toBe('UNLISTED')
  })

  it('UNLISTED: a same-symbol coin with no Solana contract gives us no real mint to point at', async () => {
    const mint = 'Meme1111111111111111111111111111111111111111'
    const cg = fakeCg({
      info: { [mint]: info({ address: mint, name: 'Bitcoin?', symbol: 'BTC' }) },
      coins: { bitcoin: { id: 'bitcoin', name: 'Bitcoin', symbol: 'btc', solanaMint: null } },
      search: { BTC: [{ id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC', marketCapRank: 1 }] },
    })
    expect((await verifyMint(cg, mint)).status).toBe('UNLISTED')
  })

  it('VERIFIED via search: no coin id on the token, but the coin lists this exact mint', async () => {
    const cg = fakeCg({
      info: { [REAL_USDT]: { ...realInfo, coinId: null } },
      coins: { tether },
      search: { USDT: searchUsdt },
    })
    expect((await verifyMint(cg, REAL_USDT)).status).toBe('VERIFIED')
  })
})
