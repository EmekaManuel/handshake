import { Hono } from 'hono'
import { createApp } from './app'
import { createCoinGecko } from './coingecko'

// Vercel (and other fetch-style runtimes) import this default export.
// The CoinGecko key comes from the environment only; it is never in the repo or sent to the app.
const apiKey = process.env.COINGECKO_API_KEY ?? ''

const app: Hono = apiKey
  ? createApp(createCoinGecko({ apiKey }))
  : new Hono().all('*', (c) => c.json({ error: { code: 'NOT_CONFIGURED', message: 'The server is missing its CoinGecko key' } }, 500))

export default app
