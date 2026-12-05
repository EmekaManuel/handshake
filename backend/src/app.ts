import { Hono } from 'hono'
import { parseBaseline } from './baseline'
import { CgError } from './coingecko'
import { REFERENCE_COIN_ID, STABLE_MINTS } from './constants'
import { FAUCET_HUSDT, FAUCET_SOL, type Faucet } from './faucet'
import { createLimiter } from './limiter'
import { computeQuote } from './quote'
import { buildBaseline, scoreRisk } from './risk'
import { isWalletAddress } from './solana'
import type { CoinGecko } from './types'
import { verifyMint } from './verify'
import { walletCard } from './wallet'
import { runWatch } from './watch'

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

class HttpError extends Error {
  constructor(
    public readonly status: 400 | 404 | 429 | 502 | 503 | 504,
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

export interface AppDeps {
  /** Absent when the faucet wallet isn't configured. */
  faucet?: Faucet
  now?: () => number
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Builds the API around a CoinGecko client, so tests and different runtimes can supply their own. */
export function createApp(cg: CoinGecko, deps: AppDeps = {}): Hono {
  const app = new Hono()
  const faucetLimit = createLimiter({ perKeyWindowMs: DAY_MS, totalMax: 30, totalWindowMs: 60 * 60 * 1000, now: deps.now })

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

  app.post('/api/watch', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { ref?: unknown; baseline?: unknown; agreedNgnPerToken?: unknown } | null
    const ref = requireMint(typeof body?.ref === 'string' ? body.ref : undefined)
    const agreed = body?.agreedNgnPerToken
    if (typeof agreed !== 'number' || !Number.isFinite(agreed) || agreed <= 0)
      throw new HttpError(400, 'BAD_RATE', 'agreedNgnPerToken must be a positive number')
    const baseline = parseBaseline(body?.baseline)
    if (!baseline || baseline.mint !== ref) throw new HttpError(400, 'BAD_BASELINE', 'baseline must be the one /api/risk returned for ref')

    const now = new Date()
    const result = await runWatch(cg, { mint: ref, baseline, agreedNgnPerToken: agreed, referenceCoinId: REFERENCE_COIN_ID, now })
    if (!result) throw new HttpError(502, 'NO_PRICE', 'CoinGecko could not price this token right now')
    return c.json({ ...result, source: 'CoinGecko', timestamp: now.toISOString() })
  })

  app.get('/api/wallet', async (c) => {
    const address = c.req.query('address')
    if (!isWalletAddress(address)) throw new HttpError(400, 'BAD_ADDRESS', 'address must be a Solana wallet address')
    return c.json(await walletCard(cg, address))
  })

  app.post('/api/faucet', async (c) => {
    if (!deps.faucet) throw new HttpError(503, 'NOT_CONFIGURED', 'The test faucet is not set up on this server')
    const body = (await c.req.json().catch(() => null)) as { address?: unknown } | null
    const address = body?.address
    if (!isWalletAddress(address)) throw new HttpError(400, 'BAD_ADDRESS', 'address must be a Solana wallet address')

    const claim = faucetLimit.take(address)
    if (!claim.ok) {
      const message =
        claim.reason === 'key'
          ? `This wallet already got test funds today. Try again in ${Math.ceil(claim.retryAfterSec / 3600)} h.`
          : 'The faucet is busy. Try again in a few minutes.'
      throw new HttpError(429, 'RATE_LIMITED', message)
    }
    try {
      const { signature, confirmed } = await deps.faucet.send(address)
      return c.json({ signature, confirmed, sol: FAUCET_SOL, husdt: FAUCET_HUSDT })
    } catch (error) {
      claim.release()
      console.error('faucet failed', error instanceof Error ? error.message : 'unknown')
      throw new HttpError(502, 'FAUCET_FAILED', 'The faucet transaction failed. Please try again.')
    }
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
