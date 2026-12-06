import { timingSafeEqual } from 'node:crypto'
import { PublicKey } from '@solana/web3.js'
import bs58 from 'bs58'
import type { Hono } from 'hono'
import nacl from 'tweetnacl'
import { runBackgroundWatch, stillLocked, type BackgroundWatch } from './background-watch.js'
import { parseBaseline } from './baseline.js'
import { isExpoToken } from './expo-push.js'
import { findReplay } from './replay.js'
import { isSolanaAddress } from './solana.js'
import type { CoinGecko } from './types.js'
import type { WatchRole } from './watch-store.js'

const problem = (code: string, message: string) => ({ error: { code, message } })
const unconfigured = problem('NOT_CONFIGURED', 'Background alarms are unavailable on this server')

export const watchMessage = (trade: string, role: WatchRole, token: string): Uint8Array =>
  new TextEncoder().encode(JSON.stringify(['handshake:watch:v1', trade, role, token]))

function validSignature(signature: string, key: string, message: Uint8Array): boolean {
  try {
    const bytes = bs58.decode(signature)
    return bytes.length === 64 && nacl.sign.detached.verify(message, bytes, new PublicKey(key).toBytes())
  } catch {
    return false
  }
}

function authorized(header: string | undefined, secret: string) {
  const expected = Buffer.from(`Bearer ${secret}`)
  const supplied = Buffer.from(header ?? '')
  return expected.length === supplied.length && timingSafeEqual(expected, supplied)
}

export function addBackgroundWatchRoutes(app: Hono, cg: CoinGecko, watch: BackgroundWatch | undefined, clock: () => number) {
  app.post('/api/watch/register', async (c) => {
    if (!watch) return c.json(unconfigured, 503)
    const body = await c.req.json<Record<string, unknown>>().catch(() => null)
    const { trade, role, pushToken, baseline: rawBaseline, agreedNgnPerToken: rate, agreedAt = 0, signature, replay } = body ?? {}
    const baseline = parseBaseline(rawBaseline)
    if (!isSolanaAddress(trade) || (role !== 'buyer' && role !== 'seller') || !isExpoToken(pushToken)
      || !baseline || !isSolanaAddress(baseline.mint) || typeof signature !== 'string' || signature.length > 90
      || typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0
      || typeof agreedAt !== 'number' || !Number.isSafeInteger(agreedAt) || agreedAt < 0
      || (replay !== undefined && typeof replay !== 'string')) {
      return c.json(problem('BAD_REGISTRATION', 'The background watch registration is invalid'), 400)
    }
    const recording = typeof replay === 'string' ? findReplay(replay) : undefined
    if (replay !== undefined && !recording) return c.json(problem('NO_REPLAY', 'No such replay'), 404)

    const now = clock()
    if (agreedAt > Math.floor(now / 1000) + 120)
      return c.json(problem('BAD_RATE_TIME', 'The agreed rate timestamp is in the future'), 400)
    const locked = await watch.readTrade(trade)
    if (!stillLocked(locked, now)) return c.json(problem('TRADE_CLOSED', 'This trade is no longer open'), 409)
    const wallet = locked[role]
    if (!validSignature(signature, wallet, watchMessage(trade, role, pushToken)))
      return c.json(problem('BAD_SIGNATURE', 'The wallet did not authorize these alarm notifications'), 403)
    if (!(await watch.store.takeRegistration(wallet, now)))
      return c.json(problem('RATE_LIMITED', 'Wait a minute before trying background alarms again'), 429)

    const nextAt = now + (recording ? 10_000 : 0)
    await watch.store.save({
      id: `${trade}:${role}:${recording ? 'demo' : 'live'}`,
      trade, role, token: pushToken, baseline, rate, agreedAt, replay: recording?.id ?? null, nextAt,
      expiresAt: 1000 * (locked.expiryTs + 1),
    })
    return c.json({ registered: true, nextAt })
  })

  app.post('/api/watch/unregister', async (c) => {
    if (!watch) return c.json(unconfigured, 503)
    const body = await c.req.json<{ trade?: unknown }>().catch(() => null)
    const address = body?.trade
    if (!isSolanaAddress(address)) return c.json(problem('BAD_TRADE', 'trade must be a trade address'), 400)
    if (await watch.store.hasTrade(address)) {
      if (stillLocked(await watch.readTrade(address), clock()))
        return c.json(problem('TRADE_STILL_OPEN', 'This trade is still open'), 409)
      await watch.store.removeTrade(address)
    }
    return c.json({ unregistered: true })
  })

  app.post('/api/watch/tick', async (c) => {
    if (!watch) return c.json(unconfigured, 503)
    if (!authorized(c.req.header('Authorization'), watch.cronSecret))
      return c.json(problem('UNAUTHORIZED', 'Scheduler authorization required'), 401)
    return c.json(await runBackgroundWatch(cg, watch, clock()))
  })
}
