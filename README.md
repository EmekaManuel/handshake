# Handshake

**Sell crypto for cash face to face: the coins wait in a Solana escrow, CoinGecko checks and watches the deal, and the phone rings if it goes bad before you meet.**

People in Nigeria and elsewhere sell USDT and other tokens for cash, arranged in a chat and settled at a meet-up. Handshake is an Android app for that trade. Before anyone leaves home, the seller locks the tokens in an escrow program on Solana. CoinGecko data checks that the coin is the real one, prices it in naira, scores the token's risk and shows the other wallet's trading history. While both people travel, a watchdog compares the token against its state at lock and raises an alarm if the price, liquidity, big holders or authorities change. At the meet-up the buyer shows a code signed in their wallet. The seller's phone checks it, and only then can the seller release the coins.

**Status:** working on Solana devnet with a test token. The Android APK (v1.1.0) and the hosted API are live. We ran our own tests on an Android emulator with the Fake Wallet. Three other people have installed the APK and tried it ([Status](#status)).

| | |
| --- | --- |
| Demo video (2:58) | https://x.com/marrnueldev/status/2129661199029616997 |
| Android APK, v1.1.0 | [handshake-v1.1.0.apk](https://github.com/EmekaManuel/handshake/releases/download/v1.1.0/handshake-v1.1.0.apk) |
| Hosted API | https://handshake-api-seven.vercel.app |
| Escrow program (devnet) | [`EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh`](https://explorer.solana.com/address/EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh?cluster=devnet) |
| Test token hUSDT (devnet, 6 decimals) | [`HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX`](https://explorer.solana.com/address/HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX?cluster=devnet) |
| Source | https://github.com/EmekaManuel/handshake |

**Hackathon:** Long Tail (CoinGecko API x Superteam), track "Seeker Mobile Apps with Coingecko Data".

**Judging? Start at [Check it yourself](#check-it-yourself).** It takes about 5 minutes and needs no keys, no wallet and no funds.

| Fake USDT blocked | Naira rate and 7-day range | Alarm on a locked phone | Home-screen widget |
| --- | --- | --- | --- |
| <img src="docs/v110-fake-usdt-blocked.png" width="200" alt="New trade screen: a look-alike USDT pasted by address is marked 'This isn't the real USDT', the real coin's address is shown, and the Lock button is disabled"> | <img src="docs/v110-naira-rate.png" width="200" alt="New trade screen with USDT selected: Verified USDT, today's rate of about 1,358 naira per USDT on a 7-day low-to-high bar, and the cash the buyer pays"> | <img src="docs/v110-alarm-lock-screen.png" width="200" alt="Android lock screen showing a Handshake alarm notification, 'Harder to sell: buyers pulled money out', sent as a test alarm while the app was closed"> | <img src="docs/v110-widget-locked.png" width="200" alt="Home-screen widget: USDT in naira at 1,354, its 7-day range, and a green 'Locked, watching. All clear' status bar with the CoinGecko credit"> |

## Contents

1. [The problem](#the-problem)
2. [Headline result](#headline-result)
3. [What it does](#what-it-does)
4. [Check it yourself](#check-it-yourself)
5. [How it works](#how-it-works)
6. [Track and sponsor requirements](#track-and-sponsor-requirements)
7. [Proof](#proof)
8. [Run it](#run-it)
9. [Status](#status)
10. [Limitations](#limitations)
11. [Costs, model and next steps](#costs-model-and-next-steps)
12. [Layout](#layout)
13. [Disclosure](#disclosure)
14. [License](#license)

## The problem

A cash trade for crypto is usually agreed in a chat and settled in person. Between agreeing and meeting, four things can go wrong, and the person paying cash carries the risk:

- **The coin can be a copy.** Anyone can mint a token named "USDT". A wallet screenshot or a "transfer complete" message looks the same for the copy as for the real coin.
- **The seller may not have the coins, or may move them** before the meet-up.
- **The price can move while both people travel.** USDT/NGN moves when the naira moves. A long-tail token can collapse: LIBRA's price fell 86% in about two hours on 14 Feb 2025 (our [recorded replay](backend/replays/libra-20250215.json), built from CoinGecko pool data).
- **Neither side knows anything about the other wallet.**

## Headline result

For a look-alike USDT, the live API returns `IMPOSTER` and names the real mint, and the app keeps **Lock** disabled. For a replay of the LIBRA rug, the watchdog raises `PRICE_MOVE` (−39.7% against the agreed rate) on its first reading, at 22:59 UTC on 14 Feb 2025, while the coins would still be in escrow. You can check both with one `curl` each ([Check it yourself](#check-it-yourself)). On 7 Dec 2026, all 173 automated tests passed: backend 128, app 30, escrow program 15 ([Proof](#proof)).

## What it does

| Who | What they get |
| --- | --- |
| Seller | Picks a coin (USDT, SOL, SKR, anything the wallet holds, or any mint by address). Sees whether it is the real coin, today's naira rate with a ±1.5% band and the 7-day range, a 0–100 risk score, and the buyer's trust card. Locks the tokens in escrow with one wallet signature, then shares one link. At the meet-up, scans the buyer's code and releases. |
| Buyer | Opens the link: in a chat app it shows a preview card, in a browser a page, and in a Solana Actions client a Blink with **Cancel trade**. Sees the seller's trust card and the same watchdog. Can cancel at any time before release. Shows a release code signed in their wallet. |
| Both | An alarm (notification, sound, vibration, full-screen sheet) when the deal changes, with **Re-quote** at today's rate (both sides sign) or **Walk away**. A home-screen widget with the USDT/NGN rate and trade status. |
| New users | **Get practice money** (0.05 devnet SOL and 100 hUSDT, once per wallet per day), a **Practice trade** against a bot seller, and **Replay of a real rug**. |

## Check it yourself

About 5 minutes. No API key, wallet or funds needed. All commands were run on 7 Dec 2026 and their output is copied below.

### 1. The live result: a fake USDT is refused

```bash
# A look-alike token that calls itself USDT, on Solana mainnet
curl -s "https://handshake-api-seven.vercel.app/api/verify?ref=HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb"
```

```json
{"status":"IMPOSTER","coinId":"tether","name":"Tether","symbol":"USDT","officialMint":"Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB","tokenName":"Tether USD","tokenSymbol":"USDT","message":"This is not the real USDT. The real one is Es9v…wNYB."}
```

```bash
# The real USDT mint
curl -s "https://handshake-api-seven.vercel.app/api/verify?ref=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"
```

```json
{"status":"VERIFIED","coinId":"tether","name":"Tether","symbol":"USDT","officialMint":"Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB","tokenName":"USDT","tokenSymbol":"USDT","message":"Verified: this is the real Tether (USDT) listed on CoinGecko."}
```

And the rug replay, reading 1:

```bash
curl -s "https://handshake-api-seven.vercel.app/api/replay/libra-20250215?t=1"
```

Excerpt: `"takenAt":"2025-02-14T22:59:59.000Z"`, `"priceChangePct":-39.7`, `"alarms":[{"type":"PRICE_MOVE","message":"Price is 39.7% below the agreed rate: ₦3,781.50 now, ₦6,267.72 agreed."}]`.

### 2. Don't trust our site

- **The real USDT contract:** CoinGecko's [Tether page](https://www.coingecko.com/en/coins/tether) lists `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` as the Solana contract. That is the mint our API names.
- **The program is deployed:** [`EtzXrK…x8Nh` on Solana Explorer (devnet)](https://explorer.solana.com/address/EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh?cluster=devnet).
- **A buyer cancelled a trade from its Action link:** [transaction on Solana Explorer](https://explorer.solana.com/tx/3k7zvEe3u5GXdZLN247cvU64zTNueXaqqDA5wrSggGEzwiY7wyRuLH1tHnZTeHUDXCsWVZUpaoz7ywcx9nyi29c9?cluster=devnet). The vault's 25 hUSDT went back to the seller and both accounts closed.

### 3. Watch it refuse

```bash
# Ask the Blink endpoint to build a Cancel for a wallet that is not the buyer
curl -s -X POST "https://handshake-api-seven.vercel.app/api/actions/trade/4QUCYk8FqF4gYqSbnaVGPt3gbGiiM4bGR6A7Bfu2qBpX/cancel" \
  -H 'content-type: application/json' \
  -d '{"account":"HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX"}'
```

```json
{"message":"Only the buyer can cancel this trade. Switch to the buyer’s wallet."}
```

```bash
# Ask the practice bot to release a trade that is not a practice trade
curl -s -X POST "https://handshake-api-seven.vercel.app/api/practice/release" \
  -H 'content-type: application/json' \
  -d '{"trade":"4QUCYk8FqF4gYqSbnaVGPt3gbGiiM4bGR6A7Bfu2qBpX","qrPayload":"{}"}'
```

```json
{"error":{"code":"NOT_PRACTICE","message":"That is not a practice trade"}}
```

Trade `4QUC…qBpX` is a devnet trade whose expiry has passed but which nobody has reclaimed yet. If someone reclaims it, the first command returns a "trade finished" message instead.

### 4. Run it offline

The backend tests run against recorded CoinGecko responses in [`backend/test/fixtures/`](backend/test/fixtures/), so they need no network access or key.

```bash
git clone https://github.com/EmekaManuel/handshake && cd handshake
cd backend && npm install && npm test
```

```
 Test Files  13 passed (13)
      Tests  128 passed (128)
```

```bash
cd ../app && npm install && npm test
```

```
ℹ tests 30
ℹ pass 30
ℹ fail 0
```

To try the app itself, see [Run it](#run-it).

## How it works

```
  Android app (Expo)                 API (Hono, Vercel)        CoinGecko Pro
 +---------------------+  verify   +-------------------+  key  +-------------+
 | New trade           |---------->| /api/verify       |------>| coins,      |
 | Trade room, alarm   |  quote    | /api/quote        |       | search,     |
 | Release (camera)    |  risk     | /api/risk         |       | onchain     |
 | Widget              |  watch    | /api/watch (30 s) |       | tokens,     |
 +---------------------+---------->| /api/actions (Blink)      | pools,      |
      |  Mobile Wallet Adapter     +-------------------+       | wallets     |
      v                                                        +-------------+
 +---------------------+  lock / release / cancel / reclaim
 | Wallet (Fake Wallet)|---------------------------------------+
 +---------------------+                                       v
                                         +-----------------------------------+
                                         | Escrow program (Anchor, devnet)   |
                                         | Trade PDA + vault token account   |
                                         +-----------------------------------+
```

1. **Check.** The app asks the API for the real-coin check, the naira quote, the risk score and the other wallet's trust card ([`backend/src/verify.ts`](backend/src/verify.ts), [`quote.ts`](backend/src/quote.ts), [`risk.ts`](backend/src/risk.ts), [`wallet.ts`](backend/src/wallet.ts)). Only the API holds the CoinGecko key and calls CoinGecko, and it caches each response for 30 seconds ([`coingecko.ts`](backend/src/coingecko.ts)). **Lock** stays disabled for `IMPOSTER`, and for any trade bigger than 10% of the token's biggest pool ([`sellability.ts`](backend/src/sellability.ts)).
2. **Lock.** The seller signs one transaction through Mobile Wallet Adapter (MWA, the Solana Mobile protocol that lets an app ask a wallet app to sign). It calls the program's `lock` instruction ([`lock.rs`](program/programs/handshake_escrow/src/instructions/lock.rs)). The tokens move into a vault token account owned by a program-derived address (PDA, an account the program controls with no private key), seeded by `["trade", seller, trade_id]`. A memo records the reference token and the agreed naira rate ([`app/features/escrow/memo.ts`](app/features/escrow/memo.ts)).
3. **Share.** The seller shares `<API>/api/actions/trade/<trade address>` ([`blink.ts`](backend/src/blink.ts)). This is a Solana Action: a URL that returns a JSON description of buttons, which wallets and X show as a Blink. It offers **Cancel trade** to the buyer only. `actions.json` at the API root maps the path.
4. **Watch.** While the trade room is open, the app posts the baseline it saved at lock to `/api/watch` every 30 seconds ([`watch.ts`](backend/src/watch.ts)). The API returns alarms: `PRICE_MOVE` (3% from the agreed naira rate), `LIQUIDITY_PULLED` (top pool down 30%), `WHALE_SELLING` (a top-10 holder down 10%), `AUTHORITY_CHANGED`. Optionally, a background watcher checks every minute and sends a push alarm ([docs/background-alarms.md](docs/background-alarms.md)).
5. **Release.** The buyer signs `handshake:v1:<trade address>:<unix time>` with MWA `signMessages`. The seller's phone checks the code's shape, that it is for this trade, that the trade is still locked, that it names the trade's buyer, that the ed25519 signature is the buyer's, and that it is no older than 120 seconds ([`app/features/release/release-qr.ts`](app/features/release/release-qr.ts)). Then the seller signs `release`, and the program pays the buyer and closes both accounts ([`release.rs`](program/programs/handshake_escrow/src/instructions/release.rs)).
6. **If it goes wrong.** The buyer can `cancel` at any time before release ([`cancel.rs`](program/programs/handshake_escrow/src/instructions/cancel.rs)). The seller can `reclaim` after the expiry they chose, between 5 minutes and 24 hours ([`reclaim.rs`](program/programs/handshake_escrow/src/instructions/reclaim.rs)).

**Devnet token, mainnet data.** No real money moves. The escrow holds hUSDT, a devnet test token made for this project. Each trade also records a **reference token**: a Solana mainnet mint (USDT by default) that CoinGecko verifies, prices and watches. So 25 hUSDT with USDT as reference is priced and watched as 25 real USDT. Because Solana addresses are the same on both networks, the trust card reads an address's mainnet history.

## Track and sponsor requirements

The listing is "Long Tail: Seeker Mobile Apps with Coingecko Data" (CoinGecko API x Superteam). The first column of each table quotes it.

### Requirements

| Requirement (listing's words) | Evidence | Code |
| --- | --- | --- |
| "Scaffold your app with `npx solana-mobile@latest create` and pick a template" | Scaffolded with that command, template `expo-web3js-minimal`, in the first commit `7a3fc93` on 5 Dec 2026 ([PROGRESS.md](PROGRESS.md), phase 0) | [`app/`](app/) |
| "Native Android app. Expo, React Native or Kotlin … Wrapped web apps are not accepted" | An Expo / React Native app. It has no `react-native-webview` dependency. | [`app/package.json`](app/package.json) |
| "The app must connect and sign through Mobile Wallet Adapter or Seeker Connect." | From 2:13, the demo video shows a screen recording of the v1.1.0 APK on an emulator (7 Dec 2026). It connects and approves in the Fake Wallet, signs a message, gets a 25 hUSDT lock from the practice bot, then signs the release code and receives the coins. Steps to repeat it are in [Run it](#run-it). | [`app/features/wallet/`](app/features/wallet/) |
| "Coingecko data must be a core part of the product, and attributed wherever it is shown" | Every step of a trade calls CoinGecko (table below), and without it **Lock** stays disabled. "Data provided by CoinGecko", with a link, appears on every screen, card and widget that shows the data ([trade-link card](docs/trade-link-card.png), widget screenshot above). | [`backend/src/coingecko.ts`](backend/src/coingecko.ts), [`app/components/ds/attribution.tsx`](app/components/ds/attribution.tsx) |
| "Call Coingecko through a small proxy or backend you control, so no API key ships in the app, and never commit a key to the repo." | Only the backend reads the key, from `COINGECKO_API_KEY`. The app's `.env.example` holds only public `EXPO_PUBLIC_*` values and a path to the Firebase config file. On 6 Dec 2026 a script over `git cat-file --batch-all-objects` searched every git object, and found no key. | [`app/.env.example`](app/.env.example), [`backend/.env.example`](backend/.env.example) |
| "Deployed. The app works against devnet or mainnet." | Devnet. The program and the test token are on Solana Explorer (links at the top). | [`program/`](program/) |
| "Projects must be built during the hackathon" | The first commit is on 5 Dec 2026 ([Disclosure](#disclosure)). | `git log --reverse` |

### What judges look for

| Criterion (listing's words) | Where to see it |
| --- | --- |
| "Usefulness: a real problem for a specific user." | [The problem](#the-problem): people who buy or sell crypto for cash at a meet-up. Three people besides the developer have installed the APK and tried it. There is no wider use yet ([Status](#status)). |
| "Coingecko data at work: the data drives the product" | The endpoint table below. Each step of a trade depends on CoinGecko. |
| "Execution: it works end to end. Judges install the APK and run the connect and sign flow themselves." | [Run it](#run-it), with a do-this, see-this table. 173 automated tests pass ([Proof](#proof)). |
| "Solana integration: meaningful use of Solana through Mobile Wallet Adapter" | An Anchor escrow program with four instructions. MWA signs transactions for lock, release, cancel, reclaim and re-quote, and `signMessages` signs the release code. Each trade has a Solana Action link. |
| "Design and demo: clear mobile UX and a clear 3-minute story." | [Demo video](https://x.com/marrnueldev/status/2129661199029616997), 2:58 |
| "does it only make sense on a phone" | Release happens in person with the camera. The alarm rings with the phone locked. A home-screen widget shows the trade. Every action is signed in a wallet app on the phone. |
| "Bonus points for Seeker-specific features: SKR, the Seeker Genesis Token, and a project that is ready to submit to the dApp Store." | SKR is in the coin select, with the same checks as any coin. A "Seeker verified" badge on the trust card reads the Genesis Token on mainnet; it was checked through the API against one holder and one non-holder, not on a Seeker phone ([`backend/src/seeker.ts`](backend/src/seeker.ts)). The [dApp Store packet](dapp-store/README.md) is ready but not submitted. |

### CoinGecko endpoints, step by step

Endpoints, relative to `https://pro-api.coingecko.com/api/v3`:

| Step of a trade | CoinGecko endpoints | Without it |
| --- | --- | --- |
| **Real-coin check** (before every lock, USDT and USDC included) | `/onchain/networks/solana/tokens/{mint}/info`, `/coins/{id}`, `/search?query={symbol}` | A look-alike "USDT" cannot be told from the real one. |
| **Naira rate band and 7-day range** | `/onchain/simple/networks/solana/token_price/{mint}`, `/simple/price?ids=tether&vs_currencies=usd,ngn`, `/coins/{tether, solana or seeker}/market_chart?vs_currency=ngn&days=7` | There is no rate to agree on. |
| **Risk score and starting snapshot** | `.../tokens/{mint}/info`, `.../tokens/{mint}/top_holders`, `.../tokens/{mint}/pools`, token price | No warning about authorities, concentrated holders or thin liquidity, and nothing for the watchdog to compare with. |
| **Coin select and trade size** | `/onchain/wallets/{address}/balances`, `.../tokens/{mint}/pools` | No list of what the seller holds. Nothing warns when a trade is over 2% of the biggest pool, or blocks it over 10%. |
| **Trust card** | `/onchain/wallets/{address}/pnl`, `/onchain/networks/solana/wallets/{address}/trades`, `/onchain/wallets/{address}/balances` | The other side is an anonymous address. |
| **Watchdog** | token price, `/simple/price`, `.../tokens/{mint}/info`, `.../top_holders?holders=40`, `.../tokens/{mint}/pools`, `/onchain/networks/solana/pools/{pool}` | A crash, pulled liquidity, a whale selling or a changed authority goes unnoticed. |
| **Rug replay** (recorded once) | `/onchain/networks/solana/pools/{pool}/ohlcv/minute`, `.../pools/{pool}/trades/range`, `/coins/tether/history` | No real collapse to show the alarm on. |

**What we did not do (negative evidence):**

- No CoinGecko key in the app or in git history. On 6 Dec 2026 we searched every git object, unreachable ones included, with a script over `git cat-file --batch-all-objects`; gitleaks was not installed ([PROGRESS.md](PROGRESS.md), phase 9).
- The app makes no direct CoinGecko calls: all requests go to `EXPO_PUBLIC_API_URL`.
- The release code is not checked on chain; see [Limitations](#limitations).

## Proof

| What | Result | Check it |
| --- | --- | --- |
| Backend tests | 128 passed, 13 files (7 Dec 2026) | `cd backend && npm test` |
| App tests | 30 passed (7 Dec 2026) | `cd app && npm test` |
| Program tests | 15 passing on a local validator (7 Dec 2026); the same 15 passed earlier against the program on devnet ([PROGRESS.md](PROGRESS.md)) | `cd program && anchor test --validator legacy` (about 5 minutes) |
| Fake USDT is refused | `IMPOSTER`, real mint named | [Check it yourself, step 1](#1-the-live-result-a-fake-usdt-is-refused) |
| Rug replay rings on the first reading | `PRICE_MOVE` −39.7% at reading 1. `LIQUIDITY_PULLED` from reading 2. The price is down 86% by reading 9. | `curl .../api/replay/libra-20250215?t=1` … `t=10` |
| Blink Cancel works for the buyer | Trade closed, 25 hUSDT returned | [transaction](https://explorer.solana.com/tx/3k7zvEe3u5GXdZLN247cvU64zTNueXaqqDA5wrSggGEzwiY7wyRuLH1tHnZTeHUDXCsWVZUpaoz7ywcx9nyi29c9?cluster=devnet) |
| Wallet flow on the APK | Connect, sign, lock, release recorded on 7 Dec 2026 | [demo video](https://x.com/marrnueldev/status/2129661199029616997), from 2:13 |

### Attack gallery

| Attack | What happens | Where it is tested |
| --- | --- | --- |
| Seller offers a token named USDT that is not Tether | `IMPOSTER`, **Lock** disabled, real mint named | [`backend/test/`](backend/test/), live `curl` above, [screenshot](docs/v110-fake-usdt-blocked.png) |
| Someone other than the buyer tries to cancel | Program: `NotBuyer`. Blink endpoint: `Only the buyer can cancel this trade.` | [`program/tests/handshake_escrow.ts`](program/tests/handshake_escrow.ts), live `curl` above |
| Someone other than the seller (or the buyer) tries to release | `NotSeller` | [`program/tests/handshake_escrow.ts`](program/tests/handshake_escrow.ts) |
| Seller reclaims before expiry | `NotExpired` | same |
| Release or cancel twice | Fails: the accounts are closed | same |
| Lock with amount 0, or expiry under 300 s or over 86400 s | `InvalidAmount`, `InvalidExpiry` | same |
| A stranger signs a release code in the buyer's name | Refused (signature) | [`app/features/release/release-qr.test.ts`](app/features/release/release-qr.test.ts) |
| A code signed for another trade, or relabelled for this one | Refused | same |
| An old code redated, or a code older than 120 s | Refused | same |
| A code for a trade that is already closed | Refused | same |
| [Screenshot of a refused code](docs/phase6-checks-refused.png) | The seller's checks fail and **Release** stays disabled | on the emulator |
| A trade bigger than 10% of the token's biggest pool | **Lock** blocked (over 2% warns) | [`backend/src/sellability.ts`](backend/src/sellability.ts) |
| Asking the practice bot to release a real trade | `NOT_PRACTICE` | live `curl` above |

## Run it

### No keys: tests only

See [Check it yourself, step 4](#4-run-it-offline). You need Node 24 and npm.

### The app, against the hosted API (Android emulator)

You need the Android SDK with an emulator, and `adb`. We tested on macOS with an emulator and the Solana Mobile Fake Wallet. Other wallets and physical phones have not been tested.

```bash
# 1. Install the Fake Wallet on the running emulator
npx solana-mobile@latest device install fakewallet
# 2. Install Handshake from the release
adb install handshake-v1.1.0.apk
```

| Do this | See this |
| --- | --- |
| Open Handshake, allow notifications, tap **Connect wallet**, authorize in the wallet | Your address on Home |
| Tap **Get practice money** | 0.05 devnet SOL and 100 hUSDT arrive (once per wallet per day) |
| Tap **Practice trade** → **Start practice trade** | The bot locks 25 hUSDT for you; the trade room opens |
| Scroll down, tap **Play replay** | The LIBRA replay plays and the alarm rings |
| Tap **Back to replay** → **Confirm and get coins**, approve in the wallet | "Coins sent"; Home shows 25 hUSDT |
| **New trade** → coin select → **Paste a coin address** → **Fake USDT** | "This isn't the real USDT", the real mint, **Lock** disabled |

A trade between two wallets: the seller pastes or scans the buyer's address (the buyer taps **Receive** to show it) and locks. The buyer taps **Show buyer code**, and the seller taps **Scan buyer code**. Scanning needs a second screen.

### Backend, locally (needs a CoinGecko Pro key)

```bash
cd backend
cp .env.example .env     # set COINGECKO_API_KEY; the wallet PnL endpoint needs the Analyst plan or higher
npm install
npm start                # http://localhost:8787
```

| Variable | Needed for |
| --- | --- |
| `COINGECKO_API_KEY` | everything |
| `SOLANA_RPC_URL` | optional; public devnet RPC when blank |
| `PROGRAM_ID`, `TEST_MINT`, `FAUCET_SECRET_KEY`, `BOT_SECRET_KEY` | faucet and practice trades (base58 devnet keys) |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_D1_API_TOKEN`, `WATCH_CRON_SECRET` | optional; alarms while the phone is locked ([docs/background-alarms.md](docs/background-alarms.md)) |
| `EXPO_PUSH_ACCESS_TOKEN` | optional; only with Expo enhanced push security |
| `MAINNET_RPC_URL` | optional; Seeker Genesis Token check |

Without the faucet and bot keys, the checks, watchdog and replay still run. Deploying to Vercel is described in [`backend/README.md`](backend/README.md).

### Build the APK

Tested with Node 24 and JDK 17.

```bash
cd app
cp .env.example .env     # see the values below
npm install
npx expo prebuild -p android
export ANDROID_HOME=~/Library/Android/sdk
cd android && NODE_ENV=production ./gradlew :app:assembleRelease
# → app/android/app/build/outputs/apk/release/app-release.apk (signed with the debug key;
#   run scripts/sign-apk.sh from the repo root to sign with your own key)
```

```bash
EXPO_PUBLIC_API_URL=https://handshake-api-seven.vercel.app
EXPO_PUBLIC_PROGRAM_ID=EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh
EXPO_PUBLIC_TEST_MINT=HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX
EXPO_PUBLIC_RPC_URL=
```

The first native build took 12 minutes on our machine. On a 16 GB machine, `CMAKE_BUILD_PARALLEL_LEVEL=3 ./gradlew ... --max-workers=3` keeps memory in check.

### Escrow program (only to change or redeploy it)

Tested with Rust 1.89, the Solana CLI and Anchor 1.2.2.

```bash
cd program
npm install
solana-keygen new -o ~/.config/solana/handshake-deployer.json   # skip if it exists: never overwrite a key
anchor keys sync                                                # your own program ID
anchor test --validator legacy                                  # local validator, about 5 minutes
anchor build && anchor program deploy --provider.cluster devnet
cd ../scripts && npm install && npm run mint-test-token && npm run fund
```

Funding the faucet and bot takes about 4.2 devnet SOL on top of the deployment. The scripts write the secrets to `backend/.env` without printing them, and they refuse to run against mainnet.

## Status

| Part | State |
| --- | --- |
| Escrow program | Live on devnet. Not audited. Upgradeable by its deployer. |
| API | Live at https://handshake-api-seven.vercel.app, using CoinGecko Pro |
| Android app v1.1.0 | Released as an APK. Run on an Android emulator with Fake Wallet. |
| Practice trade, faucet, rug replay | Live, run on the emulator |
| Trade link preview card | Live, checked in WhatsApp |
| Blink **Cancel** | The API builds the transaction. The buyer's signature was sent from a script ([transaction](https://explorer.solana.com/tx/3k7zvEe3u5GXdZLN247cvU64zTNueXaqqDA5wrSggGEzwiY7wyRuLH1tHnZTeHUDXCsWVZUpaoz7ywcx9nyi29c9?cluster=devnet)). Not yet signed inside a Blink client. |
| Background alarms (phone locked, app closed) | Built and run on the emulator. Not tried on a physical phone. |
| Two-device trade with camera release | Built. Run on the emulator with accounts switched on one device. The camera scan between two phones has not been re-run on v1.1.0. |
| "Seeker verified" badge | Checked against one holder and one non-holder through the API. Not run on a Seeker phone. |
| Rug replay | Simulated: a real rug's recorded data, played back through the live watchdog rules |
| Real users | Three testers installed the APK and tried it on 6 and 7 Dec 2026. All three reported that it worked ([Traction](#costs-model-and-next-steps)). No public users yet. |
| dApp Store | Listing packet ready ([dapp-store/README.md](dapp-store/README.md)); not submitted |

## Limitations

- **Cash moves off chain.** The program cannot force a seller to release after being paid. Pay face to face, and stay until your phone shows the coins were sent.
- **The release code is checked by the seller's app** (and the practice bot), not by the program. On chain, `release` needs only the seller's signature.
- **Devnet only.** The program is upgradeable by its deployer and has not been audited.
- **The naira rate is CoinGecko's Tether price in NGN.** It is a reference, not a quote from a local cash market.
- **Our own tests ran on an Android emulator with the Fake Wallet only.**
- **The watchdog runs while the trade room is open.** Background alarms need the optional Cloudflare setup, and Android blocks push after a force-stop until the app is opened again.
- **A mint or freeze authority being handed over** to another key raises no alarm. Switching one on or off does.
- **The LIBRA replay** has ten readings 15 minutes apart. It has no historical holder or authority data, and liquidity is estimated from archived pool balances.
- **Rate limits are kept in memory** per serverless instance.
- **SKR and SOL** are priced and watched with real data, but trades lock devnet tokens. SOL lock and reclaim were run; release and cancel of a SOL trade were not.
- **Blinks on X:** X shows the Blink card only for domains in Dialect's registry, and ours is not registered. dial.to was unavailable when we tried it.

[All known limitations](docs/limitations.md)

## Costs, model and next steps

**Running costs:**

- CoinGecko API: we use the Analyst plan that CoinGecko gives registered hackathon builders free until 31 Dec 2026. The trust card's wallet PnL endpoint needs Analyst or higher, so after that date the app needs a paid Analyst plan (the listing values one year at $1,548).
- Vercel hosts the API on the free Hobby plan.
- About 4.2 devnet SOL to fund the faucet and bot (free from devnet faucets).

**Business model:** a fee on each completed trade. The fee amount is not set yet, and none is charged on devnet.

**Traction:** three testers installed the APK and tried it: two on 6 Dec 2026 and one on 7 Dec 2026. All three reported that everything worked. They liked the speed and the thinking behind the design, and the idea of P2P trading, which usually happens online, carried over to face-to-face deals with an on-chain escrow. This is our summary of what they said, not quotes. We have no public users yet.

**Next:**

- Sign Cancel inside a Blink client, and register the domain with Dialect.
- Run the two-phone camera release on physical phones.
- Publish to the Solana dApp Store (publisher account, privacy notice URL, support email).
- Check the release code on chain, so a seller's app cannot skip it.
- A security review of the program before any mainnet deployment.

## Layout

```
app/        Expo app (Solana Mobile template): features/ (escrow, release, alarm, watchdog, …), widgets/
program/    Anchor escrow program (programs/handshake_escrow) and tests (tests/handshake_escrow.ts)
backend/    Hono API, the only holder of the CoinGecko key; test/ with recorded CoinGecko fixtures;
            replays/ with the LIBRA rug recording
scripts/    Test token, faucet and bot funding, replay recorder, APK signing
dapp-store/ dApp Store listing packet
docs/       Screenshots, limitations, background alarms, demo script
PROGRESS.md Build log: each phase, its checks and known issues
```

## Disclosure

- **Built during the hackathon.** The first commit is `7a3fc93` on 5 Dec 2026, "scaffold Handshake app from Solana Mobile template and repo layout". There are 47 commits up to 6 Dec 2026.
- **Reused code:** the app is scaffolded from the Solana Mobile template `expo-web3js-minimal` (Apache License 2.0, [`app/LICENSE`](app/LICENSE)). Its wallet tools are still on Home, under "Wallet tools".
- **AI usage:** the code, tests and docs were written with Claude Code (Anthropic), working from the project brief in [CLAUDE.md](CLAUDE.md) and logging each phase in [PROGRESS.md](PROGRESS.md). The demo video was built in code with Remotion; its narration, music and sound effects were generated with ElevenLabs.
- **Main libraries:** Expo and React Native, `@solana/web3.js`, `@wallet-ui/react-native-web3js` (Mobile Wallet Adapter), Anchor and `anchor_spl::token_interface`, Hono, `tweetnacl`, `bs58`, Vitest.
- **Data:** CoinGecko API (Pro). Data provided by [CoinGecko](https://www.coingecko.com/?utm_source=handshake&utm_medium=referral).

## License

MIT, see [LICENSE](LICENSE). Code that came from the Solana Mobile template keeps its Apache License 2.0 ([`app/LICENSE`](app/LICENSE)).
