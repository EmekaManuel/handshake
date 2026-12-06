# Handshake backend

Hono + TypeScript API. It is the only thing that talks to CoinGecko, so the CoinGecko key lives here and never in the app.

```bash
cp .env.example .env     # then fill in COINGECKO_API_KEY (.env is git-ignored)
npm install
npm test                 # unit tests, no network
npm start                # http://localhost:8787
```

The API serves token verification, quotes, risk, wallet trust, the live watchdog, replays, the devnet faucet and practice trades. Practice needs `BOT_SECRET_KEY`, `PROGRAM_ID`, `TEST_MINT` and the devnet RPC configuration. The bot needs devnet SOL and hUSDT. The faucet uses a separate funded wallet.

### Home-screen widget API

`GET /api/widget` returns the USDT/NGN reference rate, seven-day range, 24-hour change, timestamp and attribution. The market snapshot is cached for 60 seconds. With `?trade=<PDA>`, the response also reads current devnet escrow status and includes the latest watchdog verdict from D1 when one exists. Reapply `cloudflare/watch-schema.sql` if the background watcher was set up before the widget endpoint.

### LIBRA replay

`GET /api/replay/latest?t=0` starts the replay of the February 2025 LIBRA collapse. The ten steps use 15-minute CoinGecko candles and post-trade balances from Solana transactions found through CoinGecko's pool trades endpoint. The recording stores each candle, transaction signature and raw vault balance. Estimated pool liquidity is the LIBRA vault balance times the candle close, plus the USDC vault balance valued at $1 per USDC. The replay uses a single historical CoinGecko USD-to-NGN rate and marks historical holder and authority checks as unavailable. [LIBRA pool on GeckoTerminal](https://www.geckoterminal.com/solana/pools/BzzMNvfm7T6zSGFeLXzERmRxfKaNLdo4fSzvsisxcSzz) · [TRM Labs investigation](https://www.trmlabs.com/resources/blog/the-libra-affair-tracking-the-memecoin-that-launched-a-scandal-in-argentina)

To record the same market window from the sources again, run this in `scripts/`:

```bash
npm run record-replay -- BzzMNvfm7T6zSGFeLXzERmRxfKaNLdo4fSzvsisxcSzz --until 2025-02-15T01:00:00Z
```

## Deploy to Vercel

```bash
npm i -g vercel
cd backend
vercel login
vercel link
vercel env add COINGECKO_API_KEY production   # paste the key when prompted; it is stored by Vercel, not in the repo
vercel env add SOLANA_RPC_URL production
vercel env add PROGRAM_ID production
vercel env add TEST_MINT production
vercel env add BOT_SECRET_KEY production
vercel env add FAUCET_SECRET_KEY production
vercel --prod
```
