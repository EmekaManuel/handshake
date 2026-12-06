import { Hono } from 'hono'
import type { Context } from 'hono'
import { type BlinkChain } from './blink-chain.js'
import { type BlinkTone, type PreviewCard, previewPng } from './blink-image.js'
import { REFERENCE_COIN_ID, WSOL_MINT, shortMint } from './constants.js'
import type { ChainTrade } from './escrow.js'
import { HttpError } from './http-error.js'
import { createLimiter } from './limiter.js'
import { isSolanaAddress, isWalletAddress } from './solana.js'
import type { CoinGecko } from './types.js'
import { verifyMint } from './verify.js'
import { walletCard } from './wallet.js'

export const APP_DOWNLOAD_URL = 'https://github.com/EmekaManuel/handshake/releases/latest'
const CARD_TTL_MS = 15_000

type Status = 'locked' | 'expired' | 'released' | 'cancelled' | 'reclaimed' | 'closed'

const STATUS_WORD: Record<Status, string> = {
  locked: 'Locked',
  expired: 'Time’s up',
  released: 'Coins sent',
  cancelled: 'Cancelled',
  reclaimed: 'Coins returned',
  closed: 'Closed',
}
const STATUS_TONE: Record<Status, BlinkTone> = {
  locked: 'brand',
  expired: 'caution',
  released: 'neutral',
  cancelled: 'neutral',
  reclaimed: 'neutral',
  closed: 'neutral',
}

export interface TradeCard {
  pda: string
  status: Status
  open: boolean
  trade: ChainTrade | null
  symbol: string | null
  amount: number | null
  amountText: string | null
  agreedNaira: number | null
  todayNgnPerToken: number | null
  expiresAt: string | null
  sellerLine: string | null
  title: string
  lines: string[]
}

const fmt = (n: number, max = 6) => n.toLocaleString('en-US', { maximumFractionDigits: max })
const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-US')}`
const MEMO = /handshake:v1;ref=([1-9A-HJ-NP-Za-km-z]{32,44});ngn=([0-9.e+-]+)/

export interface BlinkDeps {
  chain: BlinkChain
  /** The practice token's mint on devnet, so its decimals are known. */
  testMint?: string
  now?: () => number
}

export function createBlink(cg: CoinGecko, deps: BlinkDeps) {
  const now = deps.now ?? Date.now
  const cache = new Map<string, { at: number; card: TradeCard | null }>()

  async function build(pda: string): Promise<TradeCard | null> {
    const trade = await deps.chain.readTrade(pda)
    if (!trade) {
      const ending = await deps.chain.readEnding(pda)
      if (!ending) return null
      const status: Status = ending
      const lines = [
        ending === 'released' ? 'The seller sent the coins to the buyer.' : ending === 'cancelled' ? 'The buyer cancelled. The coins went back to the seller.' : ending === 'reclaimed' ? 'Time ran out. The seller took the coins back.' : 'This trade is closed.',
      ]
      return { pda, status, open: false, trade: null, symbol: null, amount: null, amountText: null, agreedNaira: null, todayNgnPerToken: null, expiresAt: null, sellerLine: null, title: 'Trade finished', lines }
    }
    const decimals = trade.mint === WSOL_MINT ? 9 : 6
    const amount = Number(trade.amount) / 10 ** decimals
    const memo = MEMO.exec((await deps.chain.readMemo(pda).catch(() => null)) ?? '')
    const ref = memo?.[1] ?? null
    const agreed = memo ? Number(memo[2]) : null
    const symbol = ref ? ((await verifyMint(cg, ref).catch(() => null))?.tokenSymbol ?? shortMint(ref)) : trade.mint === WSOL_MINT ? 'SOL' : 'USDT'

    let today: number | null = null
    if (ref) {
      const [priceUsd, usdt] = await Promise.all([cg.tokenPriceUsd(ref).catch(() => null), cg.simplePrice(REFERENCE_COIN_ID, ['usd', 'ngn']).catch(() => null)])
      if (priceUsd && usdt?.usd && usdt.ngn) today = (priceUsd * usdt.ngn) / usdt.usd
    }
    const card = await walletCard(cg, trade.seller).catch(() => null)
    const sellerLine = !card ? null : card.isNew ? 'The seller’s wallet has no trading history.' : card.trades ? `The seller’s wallet has ${fmt(card.trades, 0)} trades on record.` : null

    const status: Status = trade.expiryTs * 1000 < now() ? 'expired' : 'locked'
    const agreedNaira = agreed ? amount * agreed : null
    const amountText = `${fmt(amount)} ${symbol}`
    const lines = [
      agreedNaira ? `Worth ${naira(agreedNaira)} at the agreed rate.` : null,
      today ? `Today’s rate: ${naira(today)} per ${symbol}.` : null,
      sellerLine,
      status === 'locked' ? `Locked until ${new Date(trade.expiryTs * 1000).toUTCString()}.` : 'Time’s up. The seller can take the coins back.',
      'Data provided by CoinGecko.',
    ].filter((l): l is string => !!l)
    return { pda, status, open: true, trade, symbol, amount, amountText, agreedNaira, todayNgnPerToken: today, expiresAt: new Date(trade.expiryTs * 1000).toISOString(), sellerLine, title: `${amountText} locked for you`, lines }
  }

  async function load(pda: string): Promise<TradeCard> {
    const hit = cache.get(pda)
    if (hit && now() - hit.at < CARD_TTL_MS) {
      if (!hit.card) throw new HttpError(404, 'NO_TRADE', 'We can’t find this trade.')
      return hit.card
    }
    const card = await build(pda).catch(() => {
      throw new HttpError(502, 'CHAIN_UNAVAILABLE', 'We couldn’t read this trade right now. Try again in a moment.')
    })
    cache.set(pda, { at: now(), card })
    if (cache.size > 500) cache.delete(cache.keys().next().value!)
    if (!card) throw new HttpError(404, 'NO_TRADE', 'We can’t find this trade.')
    return card
  }

  const preview = (card: TradeCard): PreviewCard =>
    card.open
      ? {
          amount: card.amountText!,
          caption: 'locked for you',
          naira: card.agreedNaira ? `≈ ${naira(card.agreedNaira)} at the agreed rate` : null,
          statusWord: STATUS_WORD[card.status],
          tone: STATUS_TONE[card.status],
        }
      : { amount: 'Trade finished', caption: card.lines[0]!, naira: null, statusWord: STATUS_WORD[card.status], tone: 'neutral' }

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  function page(card: TradeCard, urls: { self: string; image: string; blink: string }): string {
    const description = card.lines.join(' ')
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(card.title)}</title>
<meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="Handshake">
<meta property="og:title" content="${esc(card.title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(urls.image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${esc(urls.self)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(card.title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(urls.image)}">
<style>body{margin:0;background:#f7f6f3;color:#141412;font:16px/1.5 system-ui,sans-serif}main{max-width:480px;margin:0 auto;padding:24px}img{width:100%;border-radius:16px;border:1px solid #e4e2dc}a.b{display:block;text-align:center;padding:14px;border-radius:12px;margin-top:12px;text-decoration:none;font-weight:600}.p{background:#0b6e4f;color:#fff}.s{background:#fff;color:#141412;border:1px solid #8c887e}p{color:#5e5b54}</style></head>
<body><main><img src="${esc(urls.image)}" alt="${esc(card.title)}"><h1>${esc(card.title)}</h1>${card.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
<a class="b p" href="handshake://trade/${esc(card.pda)}">Open in Handshake</a>
<a class="b s" href="${APP_DOWNLOAD_URL}">Get the Handshake app</a>
<a class="b s" href="${esc(urls.blink)}">See this as a Blink</a>
<p>This is a practice trade on a test network. Nobody can take the coins while they are locked.</p></main></body></html>`
  }

  const CRAWLER = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|skypeuripreview|googlebot|bingbot|redditbot|pinterest/i
  /** Link previews and people in a browser get the page; Blink clients, which ask for JSON, get the Action. */
  const wantsPage = (c: Context) => {
    if (CRAWLER.test(c.req.header('user-agent') ?? '')) return true
    const accept = c.req.header('accept') ?? ''
    return accept.includes('text/html') && !accept.includes('application/json')
  }

  const origin = (c: Context) => new URL(c.req.url).origin
  const cors = (c: Context) => {
    c.header('Access-Control-Allow-Origin', '*')
    c.header('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')
    c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Content-Encoding, Accept-Encoding')
  }
  const requirePda = (value: string | undefined): string => {
    if (!isSolanaAddress(value)) throw new HttpError(404, 'NO_TRADE', 'We can’t find this trade.')
    return value
  }

  const imageLimit = createLimiter({ perKeyWindowMs: 1_000, totalMax: 600, totalWindowMs: 60 * 60 * 1000, now: deps.now })
  const cancelLimit = createLimiter({ perKeyWindowMs: 5_000, totalMax: 200, totalWindowMs: 60 * 60 * 1000, now: deps.now })
  const ipOf = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local'

  function register(app: Hono) {
    app.use('/api/actions/*', async (c, next) => {
      await next()
      cors(c)
    })
    app.use('/actions.json', async (c, next) => {
      await next()
      cors(c)
    })
    app.options('/api/actions/*', (c) => {
      cors(c)
      return c.body(null, 204)
    })
    app.options('/actions.json', (c) => {
      cors(c)
      return c.body(null, 204)
    })

    // Tells Blink clients which website paths are Actions.
    app.get('/actions.json', (c) => c.json({ rules: [{ pathPattern: '/api/actions/trade/*', apiPath: '/api/actions/trade/*' }] }))

    app.get('/api/actions/trade/:pda', async (c) => {
      const card = await load(requirePda(c.req.param('pda')))
      const base = `${origin(c)}/api/actions/trade/${card.pda}`
      // JSON for Blink clients, HTML for crawlers: one URL, so a shared cache must not keep either.
      c.header('Cache-Control', 'no-store')
      c.header('Vary', 'Accept, User-Agent')
      if (wantsPage(c)) {
        const blink = `https://dial.to/devnet?action=${encodeURIComponent(`solana-action:${base}`)}`
        return c.html(page(card, { self: base, image: `${base}/image.png`, blink }))
      }
      const links: { type: 'external-link' | 'transaction'; href: string; label: string }[] = [{ type: 'external-link', href: base, label: 'Open in Handshake' }]
      if (card.open) links.push({ type: 'transaction', href: `${base}/cancel`, label: 'Cancel trade' })
      return c.json({
        type: 'action',
        icon: `${base}/image.png`,
        title: card.title,
        description: card.lines.join(' '),
        label: 'Open in Handshake',
        ...(card.open ? {} : { disabled: true }),
        links: { actions: links },
      })
    })

    app.get('/api/actions/trade/:pda/image.png', async (c) => {
      const claim = imageLimit.take(ipOf(c))
      if (!claim.ok) throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Try again in a moment.')
      const card = await load(requirePda(c.req.param('pda')))
      c.header('Content-Type', 'image/png')
      c.header('Cache-Control', 'public, max-age=60, s-maxage=60')
      return c.body(new Uint8Array(previewPng(preview(card))))
    })

    // Only the buyer can build this. The transaction is unsigned; the buyer's wallet signs it.
    app.post('/api/actions/trade/:pda/cancel', async (c) => {
      const body = (await c.req.json().catch(() => null)) as { account?: unknown } | null
      const account = body?.account
      if (!isWalletAddress(account)) throw new HttpError(400, 'BAD_ACCOUNT', 'We need your wallet address to build this.')
      const claim = cancelLimit.take(`${ipOf(c)}:${account}`)
      if (!claim.ok) throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Try again in a few seconds.')
      const card = await load(requirePda(c.req.param('pda')))
      if (!card.trade) throw new HttpError(409, 'TRADE_CLOSED', 'This trade is already finished, so there is nothing to cancel.')
      if (account !== card.trade.buyer) throw new HttpError(403, 'NOT_BUYER', 'Only the buyer can cancel this trade. Switch to the buyer’s wallet.')
      const transaction = await deps.chain.buildCancel(card.trade, account)
      return c.json({ type: 'transaction', transaction, message: 'Cancel the trade. The coins go back to the seller.' })
    })
  }

  return { register, load, preview, page }
}
