import { Hono } from 'hono'
import { CgError } from './coingecko'
import { REFERENCE_COIN_ID, STABLE_MINTS } from './constants'
import { computeQuote } from './quote'
import { buildBaseline, scoreRisk } from './risk'
import type { CoinGecko } from './types'
import { verifyMint } from './verify'

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

class HttpError extends Error {
  constructor(
    public readonly status: 400 | 404 | 502 | 503 | 504,
    public readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

function requireMint(value: string | undefined): string {
  if (!value || !MINT_RE.test(value)) throw new HttpError(400, 'BAD_REF', 'ref must be a Solana mint address')
  return value
}

/** Builds the API around a CoinGecko client, so tests and different runtimes can supply their own. */
export function createApp(cg: CoinGecko): Hono {
  const app = new Hono()

  app.get('/api/health', (c) => c.json({ ok: true, source: 'CoinGecko' }))

  app.get('/api/verify', async (c) => {
    const ref = requireMint(c.req.query('ref'))
    return c.json(await verifyMint(cg, ref))
  })

  app.get('/api/quote', async (c) => {
    const ref = requireMint(c.req.query('ref'))
    const amount = Number(c.req.query('amount'))
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'BAD_AMOUNT', 'amount must be a positive number of tokens')

    const [priceUsd, usdt, chart] = await Promise.all([
      cg.tokenPriceUsd(ref),
      cg.simplePrice(REFERENCE_COIN_ID, ['usd', 'ngn']),
      cg.marketChart(REFERENCE_COIN_ID, 'ngn', 7),
    ])
    if (priceUsd === null) throw new HttpError(404, 'NO_PRICE', 'CoinGecko has no price for this token')
    if (!usdt?.usd || !usdt.ngn) throw new HttpError(502, 'NO_NGN_RATE', 'CoinGecko could not provide the naira rate right now')
    return c.json(computeQuote({ ref, amount, priceUsd, usdtUsd: usdt.usd, usdtNgn: usdt.ngn, chartNgn: chart }))
  })

  app.get('/api/risk', async (c) => {
    const ref = requireMint(c.req.query('ref'))
    const stable = STABLE_MINTS.has(ref)
    const [info, holders, pools, priceUsd] = await Promise.all([
      cg.tokenInfo(ref),
      stable ? Promise.resolve(null) : cg.topHolders(ref),
      cg.tokenPools(ref),
      cg.tokenPriceUsd(ref),
    ])
    const now = new Date()
    const risk = scoreRisk({ mint: ref, info, holders, pools, now })
    return c.json({
      ref,
      ...risk,
      baseline: buildBaseline({ mint: ref, priceUsd, info, holders, pools, now }),
      source: 'CoinGecko',
      timestamp: now.toISOString(),
    })
  })

  app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'No such route' } }, 404))

  // JSON errors only. Never a stack trace, never the upstream body.
  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: { code: err.code, message: err.message } }, err.status)
    if (err instanceof CgError) {
      const status = err.status === 503 || err.status === 504 ? err.status : 502
      return c.json({ error: { code: 'UPSTREAM', message: err.message } }, status)
    }
    console.error('unhandled error', err instanceof Error ? err.message : 'unknown')
    return c.json({ error: { code: 'INTERNAL', message: 'Something went wrong' } }, 500)
  })

  return app
}
