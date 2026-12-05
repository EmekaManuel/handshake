# Handshake backend

Hono + TypeScript API. It is the only thing that talks to CoinGecko, so the CoinGecko key lives here and never in the app.

```bash
cp .env.example .env     # then fill in COINGECKO_API_KEY (.env is git-ignored)
npm install
npm test                 # unit tests, no network
npm start                # http://localhost:8787
```

Routes so far: `GET /api/health`, `/api/verify?ref=<mint>`, `/api/quote?ref=<mint>&amount=<tokens>`, `/api/risk?ref=<mint>`.

## Deploy to Vercel

```bash
npm i -g vercel
cd backend
vercel login
vercel link
vercel env add COINGECKO_API_KEY production   # paste the key when prompted; it is stored by Vercel, not in the repo
vercel --prod
```
