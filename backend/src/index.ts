import { Hono } from 'hono'
import type { BackgroundWatch } from './background-watch.js'
import { createApp } from './routes.js'
import { createCoinGecko } from './coingecko.js'
import { createPracticeChain, createTradeReader, type PracticeChain } from './escrow.js'
import { createExpoPush } from './expo-push.js'
import { createSolanaFaucet, type Faucet } from './faucet.js'
import { createBlinkChain } from './blink-chain.js'
import { createSeekerCheck } from './seeker.js'
import { createD1Query, createWatchStore } from './watch-store.js'

// Vercel (and other fetch-style runtimes) import this default export.
// Secrets come from the environment only; they are never in the repo or sent to the app.
const env = process.env
const apiKey = env.COINGECKO_API_KEY ?? ''

function faucetFromEnv(): Faucet | undefined {
  if (!env.FAUCET_SECRET_KEY || !env.TEST_MINT) return undefined
  try {
    return createSolanaFaucet({ rpcUrl: env.SOLANA_RPC_URL, secretKey: env.FAUCET_SECRET_KEY, mint: env.TEST_MINT })
  } catch {
    console.error('faucet disabled: check FAUCET_SECRET_KEY, TEST_MINT and SOLANA_RPC_URL') // never log the values
    return undefined
  }
}

function practiceFromEnv(): PracticeChain | undefined {
  if (!env.BOT_SECRET_KEY || !env.TEST_MINT) return undefined
  try {
    return createPracticeChain({ rpcUrl: env.SOLANA_RPC_URL, secretKey: env.BOT_SECRET_KEY, mint: env.TEST_MINT, programId: env.PROGRAM_ID })
  } catch {
    console.error('practice bot disabled: check BOT_SECRET_KEY, TEST_MINT, PROGRAM_ID and SOLANA_RPC_URL') // never log the values
    return undefined
  }
}

function backgroundWatchFromEnv(): BackgroundWatch | undefined {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, CLOUDFLARE_D1_API_TOKEN, WATCH_CRON_SECRET } = env
  if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_D1_DATABASE_ID || !CLOUDFLARE_D1_API_TOKEN || !WATCH_CRON_SECRET)
    return undefined
  try {
    return {
      store: createWatchStore(createD1Query({
        account: CLOUDFLARE_ACCOUNT_ID,
        database: CLOUDFLARE_D1_DATABASE_ID,
        token: CLOUDFLARE_D1_API_TOKEN,
      })),
      push: createExpoPush(env.EXPO_PUSH_ACCESS_TOKEN),
      readTrade: createTradeReader(env.SOLANA_RPC_URL, env.PROGRAM_ID),
      cronSecret: WATCH_CRON_SECRET,
    }
  } catch {
    console.error('background alarms disabled: check the Solana RPC and program configuration')
    return undefined
  }
}

const app: Hono = apiKey
  ? createApp(createCoinGecko({ apiKey }), {
      faucet: faucetFromEnv(), practice: practiceFromEnv(), backgroundWatch: backgroundWatchFromEnv(),
      blink: { chain: createBlinkChain(env.SOLANA_RPC_URL, env.PROGRAM_ID), testMint: env.TEST_MINT },
      seeker: createSeekerCheck(env.MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com'),
      widgetTradeReader: (address) => createTradeReader(env.SOLANA_RPC_URL, env.PROGRAM_ID)(address),
    })
  : new Hono().all('*', (c) => c.json({ error: { code: 'NOT_CONFIGURED', message: 'The server is missing its CoinGecko key' } }, 500))

export default app
