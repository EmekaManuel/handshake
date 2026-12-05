import { Hono } from 'hono'
import { createApp } from './app'
import { createCoinGecko } from './coingecko'
import { createSolanaFaucet, type Faucet } from './faucet'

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

const app: Hono = apiKey
  ? createApp(createCoinGecko({ apiKey }), { faucet: faucetFromEnv() })
  : new Hono().all('*', (c) => c.json({ error: { code: 'NOT_CONFIGURED', message: 'The server is missing its CoinGecko key' } }, 500))

export default app
