import { Hono } from 'hono'
import { addBackgroundWatchRoutes } from './background-watch-routes.js'
import type { BackgroundWatch } from './background-watch.js'
import { parseBaseline } from './baseline.js'
import { CgError } from './coingecko.js'
import { REFERENCE_COIN_ID, SKR_COIN_ID, SKR_MINT, SOL_COIN_ID, STABLE_MINTS, USDT_MINT, WSOL_MINT } from './constants.js'
import type { ChainTrade, PracticeChain } from './escrow.js'
import { FAUCET_HUSDT, FAUCET_SOL, type Faucet } from './faucet.js'
import { createBlink, type BlinkDeps } from './blink.js'
import { HttpError } from './http-error.js'
import { createLimiter } from './limiter.js'
import { checkPracticeRelease, lockPracticeTrade, openPracticeTrade, sweepExpired } from './practice.js'
import { computeQuote } from './quote.js'
import { findReplay, replayStep } from './replay.js'
import { buildBaseline, scoreRisk } from './risk.js'
import { isSolanaAddress, isWalletAddress } from './solana.js'
import type { CoinGecko } from './types.js'
import { verifyMint } from './verify.js'
import type { SeekerCheck } from './seeker.js'
import { walletCard } from './wallet.js'
import { runWatch } from './watch.js'
import { listHoldings } from './holdings.js'
import { sellability } from './sellability.js'
import { createWidgetMarket, widgetTrade } from './widget.js'

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/


function requireMint(value: string | undefined): string {
  if (!value || !MINT_RE.test(value)) throw new HttpError(400, 'BAD_REF', 'ref must be a Solana mint address')
  return value
}

export interface AppDeps {
  /** Absent when the faucet wallet isn't configured. */
  faucet?: Faucet
  /** Absent when the bot wallet isn't configured. */
  practice?: PracticeChain
  backgroundWatch?: BackgroundWatch
  widgetTradeReader?: (address: string) => Promise<ChainTrade | null>
  /** Absent when no mainnet RPC is configured. */
  seeker?: SeekerCheck
  /** Absent when the escrow RPC is not configured. */
  blink?: BlinkDeps
  now?: () => number
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Builds the API around a CoinGecko client, so tests and different runtimes can supply their own. */
export function createApp(cg: CoinGecko, deps: AppDeps = {}): Hono {
  const app = new Hono()
  addBackgroundWatchRoutes(app, cg, deps.backgroundWatch, deps.now ?? Date.now)
  const faucetLimit = createLimiter({ perKeyWindowMs: DAY_MS, totalMax: 30, totalWindowMs: 60 * 60 * 1000, now: deps.now })

  const HOUR_MS = 60 * 60 * 1000
  const startLimit = createLimiter({ perKeyWindowMs: 60_000, totalMax: 40, totalWindowMs: HOUR_MS, now: deps.now })
  const releaseLimit = createLimiter({ perKeyWindowMs: 10_000, totalMax: 80, totalWindowMs: HOUR_MS, now: deps.now })
  const nowSecs = () => Math.floor((deps.now?.() ?? Date.now()) / 1000)
  const widgetMarket = createWidgetMarket(cg, deps.now ?? Date.now)

  if (deps.blink) createBlink(cg, deps.blink).register(app)

  app.get('/api/health', (c) => c.json({ ok: true, source: 'CoinGecko' }))

  app.get('/api/widget', async (c) => {
    const trade = c.req.query('trade')
    if (trade !== undefined && !isSolanaAddress(trade)) throw new HttpError(400, 'BAD_TRADE', 'trade must be a trade address')
    const readTrade = deps.widgetTradeReader ?? deps.backgroundWatch?.readTrade
    const [market, summary] = await Promise.all([
      widgetMarket(),
      trade ? widgetTrade(trade, deps.now?.() ?? Date.now(), readTrade, deps.backgroundWatch?.store.latestVerdict) : null,
    ])
    if (!market) throw new HttpError(502, 'NO_NGN_RATE', 'CoinGecko could not provide the USDT rate right now')
    // Cache market readings for 60 seconds but check the account again after a lock or close.
    c.header('Cache-Control', trade ? 'no-store' : 'public, max-age=60, s-maxage=60')
    return c.json({ ...market, trade: summary })
  })

  app.get('/api/verify', async (c) => {
    const ref = requireMint(c.req.query('ref'))
    return c.json(await verifyMint(cg, ref))
  })

  app.get('/api/quote', async (c) => {
    const ref = requireMint(c.req.query('ref'))
    const amount = Number(c.req.query('amount'))
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'BAD_AMOUNT', 'amount must be a positive number of tokens')

    // Coins whose own 7-day naira chart we know the CoinGecko id of; for the rest the range is hidden.
    const chartCoinId = ref === SKR_MINT ? SKR_COIN_ID : ref === WSOL_MINT ? SOL_COIN_ID : null
    const chartIsForToken = chartCoinId !== null
    const [priceUsd, usdt, chart, pools] = await Promise.all([
      cg.tokenPriceUsd(ref),
      cg.simplePrice(REFERENCE_COIN_ID, ['usd', 'ngn']),
      cg.marketChart(chartCoinId ?? REFERENCE_COIN_ID, 'ngn', 7),
      STABLE_MINTS.has(ref) ? Promise.resolve(null) : cg.tokenPools(ref),
    ])
    if (priceUsd === null) throw new HttpError(404, 'NO_PRICE', 'CoinGecko has no price for this token')
    if (!usdt?.usd || !usdt.ngn) throw new HttpError(502, 'NO_NGN_RATE', 'CoinGecko could not provide the naira rate right now')
    const quote = computeQuote({ ref, amount, priceUsd, usdtUsd: usdt.usd, usdtNgn: usdt.ngn, chartNgn: chart, chartIsForToken })
    const canSell = sellability({ mint: ref, amount, priceUsd, topPoolUsd: pools?.[0]?.reserveUsd ?? null })
    return c.json(canSell ? { ...quote, sellability: canSell } : quote)
  })

  app.get('/api/holdings', async (c) => {
    const address = c.req.query('address')
    if (!isWalletAddress(address)) throw new HttpError(400, 'BAD_ADDRESS', 'address must be a Solana wallet address')
    const [balances, usdt] = await Promise.all([cg.walletBalances(address), cg.simplePrice(REFERENCE_COIN_ID, ['usd', 'ngn'])])
    if (!usdt?.usd || !usdt.ngn) throw new HttpError(502, 'NO_NGN_RATE', 'CoinGecko could not provide the naira rate right now')
    const ngnPerUsd = usdt.ngn / usdt.usd
    return c.json({ address, holdings: listHoldings(balances?.holdings ?? [], ngnPerUsd), source: 'CoinGecko', timestamp: new Date().toISOString() })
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

  app.get('/api/seeker', async (c) => {
    const address = c.req.query('address')
    if (!isWalletAddress(address)) throw new HttpError(400, 'BAD_ADDRESS', 'address must be a Solana wallet address')
    const holder = deps.seeker ? await deps.seeker(address) : null
    c.header('Cache-Control', 'public, max-age=300')
    return c.json({ address, seekerVerified: holder, source: 'Solana mainnet' })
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

  app.get('/api/replay/:id', (c) => {
    const id = c.req.param('id')
    const t = Number(c.req.query('t') ?? 0)
    if (!Number.isInteger(t) || t < 0) throw new HttpError(400, 'BAD_STEP', 't must be a step number, 0 or higher')
    const replay = findReplay(id)
    if (!replay) throw new HttpError(404, 'NO_REPLAY', id === 'latest' ? 'No rug has been recorded yet' : 'No such replay')
    return c.json(replayStep(replay, t))
  })

  function practiceChain(): PracticeChain {
    if (!deps.practice) throw new HttpError(503, 'NOT_CONFIGURED', 'The practice bot is not set up on this server')
    return deps.practice
  }

  const practiceFailed = (step: string, error: unknown): HttpError => {
    console.error(`practice ${step} failed`, error instanceof Error ? error.message : 'unknown')
    return new HttpError(502, 'PRACTICE_FAILED', `The practice bot could not ${step} on devnet. Please try again.`)
  }

  app.post('/api/practice/start', async (c) => {
    const chain = practiceChain()
    const body = (await c.req.json().catch(() => null)) as { buyer?: unknown } | null
    const buyer = body?.buyer
    if (!isWalletAddress(buyer) || buyer === chain.bot) throw new HttpError(400, 'BAD_ADDRESS', 'buyer must be your Solana wallet address')

    const open = await openPracticeTrade(chain, buyer, nowSecs()).catch((e) => {
      throw practiceFailed('read your trades', e)
    })
    if (open) return c.json(open)

    const claim = startLimit.take(buyer)
    if (!claim.ok) {
      const message = claim.reason === 'key' ? `The bot just locked a trade for this wallet. Try again in ${claim.retryAfterSec} s.` : 'The practice bot is busy. Try again in a few minutes.'
      throw new HttpError(429, 'RATE_LIMITED', message)
    }
    try {
      const reference = await verifyMint(cg, USDT_MINT)
      if (reference.status !== 'VERIFIED')
        throw new HttpError(502, 'UNVERIFIED_REFERENCE', 'CoinGecko could not verify the practice trade’s USDT reference')
      await sweepExpired(chain, nowSecs()).catch(() => 0) // housekeeping: never in the way of a new trade
      const trade = await lockPracticeTrade(cg, chain, buyer, nowSecs())
      if (!trade) throw new HttpError(502, 'NO_NGN_RATE', 'CoinGecko could not provide the naira rate right now')
      return c.json(trade)
    } catch (error) {
      claim.release()
      if (error instanceof HttpError || error instanceof CgError) throw error
      throw practiceFailed('lock the trade', error)
    }
  })

  app.post('/api/practice/release', async (c) => {
    const chain = practiceChain()
    const body = (await c.req.json().catch(() => null)) as { trade?: unknown; qrPayload?: unknown } | null
    const { trade, qrPayload } = body ?? {}
    if (!isSolanaAddress(trade)) throw new HttpError(400, 'BAD_TRADE', 'trade must be a trade address')
    if (typeof qrPayload !== 'string' || qrPayload.length > 1000) throw new HttpError(400, 'BAD_PAYLOAD', 'qrPayload must be the text of your release code')

    const outcome = await checkPracticeRelease(chain, trade, qrPayload, nowSecs()).catch((e) => {
      throw practiceFailed('read the trade', e)
    })
    if (outcome.status === 'not-practice') throw new HttpError(404, 'NOT_PRACTICE', 'That is not a practice trade')
    if (outcome.status === 'refused') {
      const message = outcome.checks.find((check) => check.problem)?.problem ?? 'The code did not pass the checks'
      return c.json({ error: { code: 'CODE_REFUSED', message }, checks: outcome.checks }, 409)
    }
    const claim = releaseLimit.take(outcome.buyer)
    if (!claim.ok) throw new HttpError(429, 'RATE_LIMITED', `The bot is already releasing for this wallet. Try again in ${claim.retryAfterSec} s.`)
    try {
      const sent = await outcome.release()
      return c.json({ ...sent, checks: outcome.checks })
    } catch (error) {
      claim.release()
      throw practiceFailed('release the tokens', error)
    }
  })

  app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'No such route' } }, 404))

  // JSON errors only. Never a stack trace, never the upstream body.
  app.onError((err, c) => {
    // Blink clients read a plain { message } (the Actions spec's ActionError).
    if (err instanceof HttpError && c.req.path.startsWith('/api/actions/')) return c.json({ message: err.message }, err.status)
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
