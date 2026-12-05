// Records a real rug as it happens: watches pools, keeps every reading, and saves the pool that collapses.
// Historical USDC pools can also be replayed using CoinGecko candles and archived Solana pool balances.
//
//   npm run record-replay                          watch young, busy pools and keep the first collapse
//   npm run record-replay -- <pool> [<pool> ...]   watch the pools you name
//   npm run record-replay -- <pool> --until <ISO>  record the ten 15-minute candles ending at this UTC time
//   --minutes 120   give up after this long        --every 20   seconds between readings
//
// Needs COINGECKO_API_KEY in backend/.env (never printed). Writes backend/replays/<id>.json.
import fs from 'node:fs'
import path from 'node:path'
import { Connection, PublicKey, clusterApiUrl } from '@solana/web3.js'
import { createCoinGeckoGet, parseHolders, parseTokenInfo } from '../backend/src/coingecko'
import { USDC_MINT } from '../backend/src/constants'
import type { Replay, ReplayStep } from '../backend/src/replay'
import { BACKEND_ENV, REPO_ROOT } from './lib'

const REPLAY_DIR = path.join(REPO_ROOT, 'backend', 'replays')
const MAX_POOLS = 10
/** Readings kept from before the collapse, and taken after it. */
const BEFORE = 20
const AFTER = 6
/** A collapse: liquidity under this share of its recent high. */
const COLLAPSED_BELOW = 0.3
const MIN_PEAK_USD = 15_000
const ROTATE_AFTER_MS = 45 * 60_000
const FIND = '/onchain/pools/megafilter?networks=solana&dexes=pumpswap&pool_created_hour_max=3&reserve_in_usd_min=15000&h24_volume_usd_min=50000&sort=h24_volume_usd_desc'

const argv = process.argv.slice(2)
const takeFlag = (name: string) => {
  const i = argv.indexOf(`--${name}`)
  if (i < 0) return undefined
  const [, value] = argv.splice(i, 2)
  if (!value || value.startsWith('--')) throw new Error(`--${name} needs a value`)
  return value
}
const flag = (name: string, fallback: number) => {
  const value = takeFlag(name)
  return Number(value) > 0 ? Number(value) : fallback
}
const minutes = flag('minutes', 120)
const every = flag('every', 20)
const until = takeFlag('until')
const named = argv

const apiKey = /^COINGECKO_API_KEY=(.*)$/m.exec(fs.readFileSync(BACKEND_ENV, 'utf8'))?.[1]?.trim().replace(/^"|"$/g, '')
if (!apiKey) throw new Error('COINGECKO_API_KEY is missing from backend/.env')

const get = createCoinGeckoGet({ apiKey })

interface Watched {
  pool: string
  symbol: string
  token: string
  since: number
  authorities: { mintAuthority: boolean | null; freezeAuthority: boolean | null }
  reads: number
  steps: ReplayStep[]
  /** Index in `steps` of the first collapsed reading. */
  collapsed: number | null
}

const watched = new Map<string, Watched>()
const clockTime = () => new Date().toTimeString().slice(0, 8)

function track(pool: string) {
  if (!watched.has(pool))
    watched.set(pool, { pool, symbol: '', token: '', since: Date.now(), authorities: { mintAuthority: null, freezeAuthority: null }, reads: 0, steps: [], collapsed: null })
}

async function findPools() {
  const found: string[] = ((await get(FIND)).data ?? []).map((p: any) => String(p.attributes.address))
  for (const [pool, w] of watched)
    if (w.collapsed === null && Date.now() - w.since > ROTATE_AFTER_MS && !found.includes(pool)) watched.delete(pool)
  for (const pool of found) if (watched.size < MAX_POOLS) track(pool)
}

async function read(w: Watched) {
  const raw = await get(`/onchain/networks/solana/pools/${w.pool}?include=base_token`)
  const a = raw.data.attributes
  const priceUsd = Number(a.base_token_price_usd)
  const reserveUsd = Number(a.reserve_in_usd)
  if (!(priceUsd > 0) || !Number.isFinite(reserveUsd) || a.reserve_in_usd == null || a.reserve_in_usd === '') return
  w.token = String(raw.data.relationships.base_token.data.id).replace(/^solana_/, '')
  w.symbol = String(a.name).split('/')[0]!.trim()
  const holders = await get(`/onchain/networks/solana/tokens/${w.token}/top_holders?holders=40`)
    .then(parseHolders)
    .catch(() => null)
  if (w.reads % 6 === 0) {
    const info = await get(`/onchain/networks/solana/tokens/${w.token}/info`).then(parseTokenInfo).catch(() => null)
    if (info) w.authorities = { mintAuthority: info.mintAuthority, freezeAuthority: info.freezeAuthority }
  }
  w.reads++
  const peak = Math.max(0, ...w.steps.map((s) => s.reserveUsd))
  w.steps.push({ at: new Date().toISOString(), priceUsd, reserveUsd, holders, ...w.authorities })
  if (w.collapsed === null) {
    if (w.steps.length > BEFORE + 1) w.steps.shift()
    if (w.steps.length >= 4 && peak >= MIN_PEAK_USD && reserveUsd < peak * COLLAPSED_BELOW) {
      const baseline = w.steps.findIndex((step) => step.reserveUsd === peak)
      if (baseline < 0) return
      w.steps = w.steps.slice(baseline)
      w.collapsed = w.steps.length - 1
      console.log(`${clockTime()} COLLAPSE ${w.symbol} ${w.pool}: liquidity $${Math.round(peak)} -> $${Math.round(reserveUsd)}`)
    }
  }
}

/** Rewrites replays/index.ts to import every recording, newest first. */
function writeIndex() {
  const files = fs.readdirSync(REPLAY_DIR).filter((f) => f.endsWith('.json'))
  const dated = files.map((f) => ({ f, at: (JSON.parse(fs.readFileSync(path.join(REPLAY_DIR, f), 'utf8')) as Replay).recordedAt }))
  dated.sort((a, b) => b.at.localeCompare(a.at))
  const imports = dated.map((d, i) => `import r${i} from './${d.f}' with { type: 'json' }`).join('\n')
  const list = dated.map((_, i) => `r${i} as Replay`).join(', ')
  fs.writeFileSync(
    path.join(REPLAY_DIR, 'index.ts'),
    `// Written by scripts/record-replay.ts. Static imports, so serverless bundlers include the data.\nimport type { Replay } from '../src/replay.js'\n${imports}\n\n/** Newest first. */\nexport const replays: Replay[] = [${list}]\n`,
  )
}

function save(replay: Replay) {
  fs.mkdirSync(REPLAY_DIR, { recursive: true })
  fs.writeFileSync(path.join(REPLAY_DIR, `${replay.id}.json`), JSON.stringify(replay, null, 2) + '\n')
  writeIndex()
  console.log(`${clockTime()} saved backend/replays/${replay.id}.json with ${replay.steps.length} readings`)
}

async function saveLive(w: Watched) {
  const rate = (await get('/simple/price?ids=tether&vs_currencies=usd,ngn')).tether
  const recordedAt = new Date().toISOString()
  const slug = w.symbol.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'token'
  const id = `${slug}-${recordedAt.slice(0, 16).replace(/[-:]/g, '').replace('T', '')}`
  save({ id, symbol: w.symbol, token: w.token, pool: w.pool, recordedAt, ngnPerUsd: rate.ngn / rate.usd, steps: w.steps })
}

const CANDLE_SECONDS = 15 * 60
type Candle = NonNullable<ReplayStep['evidence']>['candle']

async function historicalStep(
  rpc: Connection,
  pool: string,
  token: string,
  route: string,
  candle: Candle,
): Promise<ReplayStep> {
  const [start, , , , priceUsd] = candle
  const end = start + CANDLE_SECONDS
  const trades = await get(`${route}/trades/range?from=${end - 30}&to=${end - 1}&per_page=10`)
  for (const { attributes: trade } of trades.data ?? []) {
    const signature: string = trade.tx_hash
    const tx = await rpc.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0 })
    if (!tx?.blockTime || tx.meta?.err) continue
    const balances = tx.meta?.postTokenBalances?.filter((balance) => balance.owner === pool) ?? []
    const base = balances.find((balance) => balance.mint === token)?.uiTokenAmount.uiAmountString
    const usdc = balances.find((balance) => balance.mint === USDC_MINT)?.uiTokenAmount.uiAmountString
    if (base == null || usdc == null) continue
    const baseBalance = Number(base)
    const usdcBalance = Number(usdc)
    return {
      at: new Date(tx.blockTime * 1000).toISOString(),
      priceUsd,
      reserveUsd: baseBalance * priceUsd + usdcBalance,
      holders: null,
      mintAuthority: null,
      freezeAuthority: null,
      evidence: { candle, signature, baseBalance, usdcBalance },
    }
  }
  throw new Error(`No archived pool balances for the candle ending at ${new Date(end * 1000).toISOString()}`)
}

async function recordHistorical(pool: string, end: string) {
  const epoch = Date.parse(end) / 1000
  if (!Number.isInteger(epoch) || epoch % CANDLE_SECONDS !== 0) throw new Error('--until needs a 15-minute boundary')
  const route = `/onchain/networks/solana/pools/${new PublicKey(pool).toBase58()}`
  const history = await get(`${route}/ohlcv/minute?aggregate=15&before_timestamp=${epoch - 1}&limit=10`)
  const { base, quote } = history.meta
  if (quote.address !== USDC_MINT) throw new Error('Historical recording requires a USDC-quoted pool')
  const candles: Candle[] = history.data.attributes.ohlcv_list
  if (candles.length < 2) throw new Error('Not enough historical price candles')

  const [year, month, day] = new Date(epoch * 1000).toISOString().slice(0, 10).split('-')
  const rate = (await get(`/coins/tether/history?date=${year}-${month}-${day}&localization=false`)).market_data?.current_price
  const ngnPerUsd = Number(rate?.ngn) / Number(rate?.usd)
  if (!Number.isFinite(ngnPerUsd) || ngnPerUsd <= 0) throw new Error('CoinGecko has no historical NGN rate')

  const rpc = new Connection(clusterApiUrl('mainnet-beta'), 'finalized')
  const steps: ReplayStep[] = []
  for (const candle of [...candles].reverse()) steps.push(await historicalStep(rpc, pool, base.address, route, candle))
  const id = `${String(base.symbol).toLowerCase().replace(/[^a-z0-9]+/g, '') || 'token'}-${year}${month}${day}`
  save({ id, symbol: base.symbol, token: base.address, pool, recordedAt: new Date().toISOString(), ngnPerUsd, method: 'historical', steps })
}

async function main() {
  if (until) {
    if (named.length !== 1 || !named[0]) throw new Error('Historical recording needs exactly one pool address')
    return recordHistorical(named[0], until)
  }
  const deadline = Date.now() + minutes * 60_000
  let lastFind = 0
  named.forEach(track)
  while (Date.now() < deadline) {
    const started = Date.now()
    if (!named.length && started - lastFind > 3 * 60_000) {
      await findPools().then(() => (lastFind = started)).catch((e: Error) => console.log(`${clockTime()} could not list pools: ${e.message}`))
    }
    await Promise.all([...watched.values()].map((w) => read(w).catch((e: Error) => console.log(`${clockTime()} ${w.symbol || w.pool}: ${e.message}`))))
    const done = [...watched.values()].find((w) => w.collapsed !== null && w.steps.length - w.collapsed > AFTER)
    if (done) return saveLive(done)
    const share = (w: Watched) => (w.steps.at(-1)?.reserveUsd ?? 0) / Math.max(1, ...w.steps.map((s) => s.reserveUsd))
    const weakest = [...watched.values()].filter((w) => w.steps.length).sort((a, b) => share(a) - share(b))[0]
    console.log(`${clockTime()} watching ${watched.size} pools${weakest ? `, weakest ${weakest.symbol} at ${Math.round(share(weakest) * 100)}% of its high` : ''}`)
    await new Promise((r) => setTimeout(r, Math.max(0, every * 1000 - (Date.now() - started))))
  }
  console.log(`No collapse in ${minutes} minutes. Run it again.`)
  process.exitCode = 2
}

void main().catch((error: Error) => {
  console.error(error.message)
  process.exitCode = 1
})
