# Handshake — project brief for Claude Code

Face-to-face crypto trades with a smoke alarm on the deal. The seller's tokens are locked in escrow before the meet-up, watched by a Coingecko-powered watchdog while both people travel, and released when the seller scans the buyer's signed QR.

**Coingecko is the core, Solana is the backbone.** Coingecko data drives every step of every trade, including plain USDT trades: is the coin real, is the rate fair, who is the counterparty, and is the deal still safe. Solana holds the money: the escrow program, wallet signatures and on-chain trade state. Without Coingecko the app is a bare escrow; without Solana there is no product.

Built for the Long Tail hackathon (Coingecko API x Superteam), **Solana Mobile track**. Deadline: about 23:59 UTC on 15 Dec 2026 (confirm on the listing). Judges install the APK themselves and run connect and sign.

## Non-negotiables (breaking any of these disqualifies the entry)

1. Native Android app (Expo / React Native), scaffolded from the official template (`npx solana-mobile@latest create`). No web view, PWA or wrapped web app.
2. Wallet connect and sign through Mobile Wallet Adapter must work on a fresh install with the Fake Wallet.
3. **No Coingecko API key in the app or the repo.** All Coingecko calls go through `backend/`. Only `EXPO_PUBLIC_*` values that are safe to publish go in the app.
4. Coingecko data is attributed on every screen that shows it ("Data provided by CoinGecko" with a link, per the attribution guide).
5. Every README claim must match working code. Never write that something works until it has been run.
6. Deployed against devnet.

## Repo layout

```
/app        Expo app (from the Solana Mobile template)
/program    Anchor workspace: the escrow program + tests
/backend    Serverless API (Hono, deployable to Vercel or Cloudflare Workers)
/scripts    One-off TS scripts: mint test token, fund bot/faucet, record a rug replay
/docs       Demo script, screenshots
CLAUDE.md   This file
PROGRESS.md Running log: what is done, what is next, known issues (update after every phase)
README.md   Submission README
```

## How the devnet demo maps to real data

The escrow runs on **devnet** with a test SPL token (`hUSDT`, 6 decimals) minted by `scripts/`. Each trade also stores a **reference token**: the mainnet mint address that Coingecko prices and watches (default: mainnet USDT). The watchdog and quotes use the reference token's real Coingecko data. The README must state this plainly.

## Escrow program (`/program`)

Anchor, latest stable. Use `anchor_spl::token_interface` so both SPL Token and Token-2022 mints work.

**Accounts**

- `Trade` PDA, seeds `[b"trade", seller, trade_id.to_le_bytes()]`
  - `seller: Pubkey`, `buyer: Pubkey`, `mint: Pubkey`, `amount: u64`, `expiry_ts: i64`, `trade_id: u64`, `bump: u8`
- Vault: token account owned by the `Trade` PDA, seeds `[b"vault", trade.key()]`

**Instructions**

| Instruction | Signer | Rules |
| --- | --- | --- |
| `lock(trade_id, amount, expiry_secs)` | seller | `amount > 0`; `300 <= expiry_secs <= 86400`; creates Trade + vault; moves `amount` seller → vault |
| `release()` | seller | moves vault → buyer's ATA (init_if_needed, seller pays); closes vault and Trade to seller |
| `cancel()` | buyer | any time before release; moves vault → seller; closes vault and Trade to seller |
| `reclaim()` | seller | only if `now > expiry_ts`; moves vault → seller; closes both to seller |

Emit events `Locked`, `Released`, `Cancelled`, `Reclaimed`. Custom errors with clear names (`NotSeller`, `NotBuyer`, `NotExpired`, `InvalidAmount`, `InvalidExpiry`).

**Tests** (must pass before moving on): happy path for each instruction; wrong signer fails for release/cancel/reclaim; early reclaim fails; double release fails (account closed).

## Backend (`/backend`)

Hono + TypeScript. Coingecko Pro base URL `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`. Cache Coingecko responses for 30 s. Rate-limit faucet and practice routes per address. Return JSON errors, never stack traces.

**Coingecko endpoints (verify exact paths and fields with the Coingecko Docs MCP before coding):**

- Simple price: `/simple/price?ids=tether&vs_currencies=usd,ngn` (USD→NGN reference)
- On-chain token price: `/onchain/simple/networks/solana/token_price/{address}`
- Token info (security: mint/freeze authority): `/onchain/networks/solana/tokens/{address}/info`
- Top holders: `/onchain/networks/solana/tokens/{address}/top_holders`
- Token's top pools: `/onchain/networks/solana/tokens/{address}/pools`
- Pool trades: `/onchain/networks/solana/pools/{pool}/trades`
- Coin detail (official contract per chain, `platforms.solana`): `/coins/{id}`
- Search (find the real coin behind a symbol): `/search?query={symbol}`
- Market chart (7-day NGN range): `/coins/{id}/market_chart?vs_currency=ngn&days=7`
- Wallet PnL and trades (trust card): find the exact endpoints in the docs

**Routes**

| Route | Purpose |
| --- | --- |
| `GET /api/verify?ref=<mint>` | real-coin check (see below): `{status: "VERIFIED" \| "IMPOSTER" \| "UNLISTED", coinId, name, symbol, officialMint, message}` |
| `GET /api/quote?ref=<mint>&amount=<tokens>` | token USD price, NGN rate, naira mid, band ±1.5%, 7-day NGN low/high and where today sits in that range, `source:"CoinGecko"`, timestamp |
| `GET /api/wallet?address=<pubkey>` | trust card: wallet age (first trade seen), number of trades, realised PnL, share of holdings in tokens scored High risk; `isNew: true` when there is no history |
| `GET /api/risk?ref=<mint>` | `{score 0–100, level, reasons[]}` (see risk score) + a `baseline` snapshot |
| `POST /api/watch` body `{ref, baseline, agreedNgnPerToken}` | `{snapshot, alarms[]}`: compares a fresh snapshot to the baseline (see watchdog rules) |
| `GET /api/replay/:id?t=<step>` | returns step `t` of a recorded rug timeline, in the same shape as `/api/watch` |
| `POST /api/faucet` body `{address}` | sends 0.05 devnet SOL + 100 hUSDT to a judge's wallet (once per address per day) |
| `POST /api/practice/start` body `{buyer}` | bot (as seller) locks 25 hUSDT to the judge's address; returns the trade PDA |
| `POST /api/practice/release` body `{trade, qrPayload}` | bot verifies the judge's signed QR exactly like the app does, then releases |

**Real-coin check** (runs before every lock, including USDT/USDC):

1. Get the mint's on-chain token info (name, symbol and, if present, its Coingecko coin ID).
2. If it has a coin ID and `/coins/{id}` lists this exact mint under `platforms.solana` → `VERIFIED`.
3. Otherwise search the symbol. If a well-ranked coin with the same symbol (e.g. Tether for "USDT") has a different Solana contract → `IMPOSTER`, with a message naming the real mint ("This is not the real USDT. The real one is Es9v…").
4. Anything else → `UNLISTED` ("Coingecko doesn't list this token; trade at your own risk").

`IMPOSTER` blocks the Lock button. `UNLISTED` needs an explicit "I understand" tick.

**Risk score** (start at 100, floor 0): mint authority present −25; freeze authority present −20; top-10 holders own > 50% −20; top pool liquidity < $50k −20; top pool younger than 7 days −10; sells > 70% of last-hour trades −10. Level: ≥70 Low, 40–69 Medium, <40 High. Every deduction becomes a plain-English reason. Stablecoins (USDT/USDC) skip all but liquidity.

**Watchdog rules** (alarms compare the fresh snapshot to the baseline taken at lock):

| Alarm | Condition |
| --- | --- |
| `PRICE_MOVE` | price moved ≥ 3% either way versus the agreed rate |
| `LIQUIDITY_PULLED` | top pool liquidity down ≥ 30% |
| `WHALE_SELLING` | any baseline top-10 holder's balance down ≥ 10% |
| `AUTHORITY_CHANGED` | mint or freeze authority differs from baseline |

For USDT/USDC only `PRICE_MOVE` applies, measured in naira: USDT/NGN moves when the naira moves, so this still protects both sides on a volatile day. Each alarm carries a one-line human message, e.g. "Liquidity down 82% in 4 minutes".

**Secrets** (`backend/.env`, never committed; `.env.example` committed with blanks): `COINGECKO_API_KEY`, `SOLANA_RPC_URL`, `PROGRAM_ID`, `TEST_MINT`, `BOT_SECRET_KEY`, `FAUCET_SECRET_KEY`.

## App (`/app`)

Keep the template's Mobile Wallet Adapter setup; extend it, don't replace it. Use the Solana Mobile agent skills for wallet code. Use the template's web3.js version. Build program instructions from the Anchor IDL (try `@coral-xyz/anchor` with the needed RN polyfills; if it fights the bundler, generate a client with Codama and record the choice in PROGRESS.md).

**Public env:** `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PROGRAM_ID`, `EXPO_PUBLIC_TEST_MINT`, `EXPO_PUBLIC_RPC_URL`.

**Screens**

1. **Home:** connect wallet; "Get test funds" (faucet); list of my open trades (as seller and buyer, read from program accounts); buttons: New trade, Practice trade, Replay a rug.
2. **New trade (seller):** pick reference token (USDT default, or paste a mainnet mint), amount, buyer address (paste or scan QR), expiry. Shows, in this order: the real-coin badge (Verified / Imposter / Unlisted), the naira rate band with the 7-day range, the risk card, and the buyer's trust card. "Lock" is disabled for Imposter tokens. "Lock" signs `lock` via MWA, saves the baseline locally, then shows an invite QR / deep link with the trade PDA.
3. **Trade room (both sides):** status (locked / released / cancelled / expired), countdown, the counterparty's trust card, live watchdog panel polling `/api/watch` every 30 s while foregrounded, alarm history. Actions: buyer → Cancel, Show release QR; seller → Scan to release, Reclaim (after expiry), Re-quote.
4. **Alarm:** on any new alarm: high-importance notification (Android channel `handshake-alarm`, max importance, custom sound, vibration) + full-screen modal with looping sound until dismissed. Modal offers Re-quote (shows new naira amount at the current rate; both sides confirm in-app) or Cancel/Walk away.
5. **Release:** buyer shows QR; seller scans with the camera, app verifies, seller signs `release`.
6. **Practice:** runs a full trade against the bot, including a replay-driven alarm.

**Release QR protocol**

- Message: `handshake:v1:<tradePda>:<unixTs>`; buyer signs it via MWA `signMessages`.
- QR payload: JSON `{v:1, trade, buyer, ts, sig}` (sig base58).
- Seller app checks: ed25519 signature valid (tweetnacl); `buyer` equals on-chain `trade.buyer`; `ts` within 120 s; trade still locked. Only then enable the release button.

**Trust card:** Solana addresses are the same on devnet and mainnet, so the card reads the address's real mainnet history from Coingecko. A wallet with no history shows "New wallet: no trading history", which is itself a warning sign. Show the card only for addresses taking part in a trade.

**Rug replay:** `scripts/record-replay.ts` captures a real rug's on-chain timeline (pool OHLCV / trades / holders for a pool chosen by the developer) into `backend/replays/<id>.json`. The replay screen swaps the watchdog's data source to `/api/replay/:id` and fast-forwards. Label it "Replay of a real rug" in the UI.

## Conventions

- TypeScript strict everywhere. Small, focused commits with clear messages.
- After each phase: run the phase's checks, update PROGRESS.md (done / next / known issues), then stop and report.
- Prefer the simplest thing that passes the phase's "done when" check. Note any cut you make in PROGRESS.md.
- Re-test install → connect → sign on a clean emulator after any change to wallet code.
- Don't add features outside this brief without asking.
- Out of scope until after submission: NFC tap, Seeker Genesis Token badge, background watching with push, dApp Store submission.

## Demo order

Open with a long-tail token or SOL trade so the full watchdog fires (replay alarm), then show a quick USDT trade where the real-coin check blocks a fake USDT.
