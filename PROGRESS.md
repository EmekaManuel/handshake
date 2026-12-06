# Progress

## Phase 0: skeleton with wallet connect and sign (Sat 5 Dec) - DONE

Done when: a signed message shows in the app on the emulator. Met: see `docs/phase0-signed-message.png`.

### Done
- App scaffolded into `app/` with `npx solana-mobile@latest create`, template `expo-web3js-minimal` (Expo 58, React Native 0.88, web3.js v1, `@wallet-ui/react-native-web3js`).
- App renamed to Handshake (package `com.handshake.p2p`, scheme `handshake`), devnet only.
- "Sign test message" signs through Mobile Wallet Adapter, verifies the signature with tweetnacl and shows it in base58.
- Repo layout, root `.gitignore`, `backend/.env.example`, `app/.env.example`.
- CoinGecko key stored in `backend/.env` (ignored by git); checked against `/api/v3/key`, HTTP 200.
- Android toolchain installed: JDK 17 (`brew openjdk@17`), SDK at `/opt/homebrew/share/android-commandlinetools`, emulator `handshake` (API 36, arm64).

### Checked on a clean emulator (debug build)
- Fresh install, then Connect: Fake Wallet asked to authorize Handshake on devnet, Authorize returned to the app showing the address.
- Sign test message: Fake Wallet asked to sign 1 payload, Authorize returned to the app showing "Signature verified" plus the signature.
- `tsc --noEmit`, `expo lint`, `expo export -p android` pass.

### Not checked
- Release APK (only the debug build has been run).
- A physical device.

## Phase 1: backend verify, quote, risk and the New trade screen (Sun 6 Dec) - DONE except deploy

### CoinGecko endpoints confirmed
The coingecko-docs MCP was added mid-session and its tools were not available, so every endpoint below was confirmed by calling the live Pro API with the project key (5 Dec 2026). Real responses are saved as test fixtures in `backend/test/fixtures/`.

| Endpoint (under `https://pro-api.coingecko.com/api/v3`) | Used for | Confirmed fields |
| --- | --- | --- |
| `/simple/price?ids=tether&vs_currencies=usd,ngn` | USD to NGN | `tether.usd`, `tether.ngn` |
| `/onchain/simple/networks/solana/token_price/{mint}` | token USD price | `data.attributes.token_prices[mint]` (string) |
| `/onchain/networks/solana/tokens/{mint}/info` | name, symbol, **coin id**, authorities | `data.attributes.coingecko_coin_id`, `.name`, `.symbol`, `.mint_authority`, `.freeze_authority`, `.holders.count`, `.gt_verified` |
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=10` | top-10 share | `data.attributes.holders[]` with `address`, `amount`, `percentage` (strings) |
| `/onchain/networks/solana/tokens/{mint}/pools` | liquidity, age, sells | `data[].attributes`: `address`, `reserve_in_usd`, `pool_created_at`, `transactions.h1.{buys,sells}` |
| `/onchain/networks/solana/pools/{pool}/trades` | replay and watchdog (later phases) | `data[].attributes`: `block_timestamp`, `kind`, `from/to_token_address`, `volume_in_usd`, `price_*_in_usd` |
| `/coins/{id}` | official Solana contract | `platforms.solana` (also `detail_platforms.solana.contract_address`) |
| `/search?query=` | find the real coin behind a symbol | `coins[]`: `id`, `name`, `symbol`, `market_cap_rank` |
| `/coins/{id}/market_chart?vs_currency=ngn&days=7` | 7-day naira range | `prices[[ms, price]]`, 168 hourly points |
| `/onchain/search/pools?query=&network=solana&include=base_token` | finding look-alike tokens | `included[]` tokens |
| `/onchain/networks/solana/trending_pools?include=base_token` | finding long-tail demo tokens | `included[]` tokens |

Not yet checked: the wallet PnL and trades endpoints for the trust card (Phase 4).

### Differences from CLAUDE.md
- The coin id is `coingecko_coin_id` on the token **info** response, as the brief guessed. It is `null` for look-alikes.
- `mint_authority` and `freeze_authority` are the strings `"yes"`, `"no"` or `"unknown"`, and are `null` for some tokens (the fake USDT below has none). We treat `null` as "couldn't check" and don't score it either way.
- Pools come back ranked by CoinGecko, not by liquidity. "Top pool" means the first one returned. Some junk pools show huge `reserve_in_usd` with zero trades, which is why we don't sort by it.
- Real fakes are rarely named exactly "USDT". Most are called `USDT-TRC20`, `ERC20-USDT`, `SOL-USDT`, `Tether USD` and so on, so `verify` also searches each word of the symbol.
- The 7-day range is the USD to NGN rate (Tether/NGN chart divided by today's Tether/USD), not a per-token range.
- The sell-share signal is only scored when the top pool had at least 10 trades in the last hour, to avoid noise.

### Demo mints (mainnet)
| Case | Mint | Result |
| --- | --- | --- |
| Official USDT | `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` | VERIFIED, risk 100 Low |
| Fake USDT ("Tether USD", symbol USDT, about $1.00, about $36k liquidity, 83% in top 10 holders) | `HBiHPHC6JFCE3cfCrERiFnJUVTzGErhZm9RmsTtzDJUb` | IMPOSTER, names the real mint, risk 60 Medium |
| Unlisted token (Wrapped NEAR, pool since Sep 2026, about $175k liquidity) | `3ZLekZYq2qkZiSpnSvabjit34tUkjSwD1JFuW9as9wBG` | UNLISTED, risk 100 Low (checked 6 Dec 2026) |
| Listed long-tail | BONK `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | VERIFIED |

These are live tokens and will drift. Re-check them before recording the demo.

### Done
- `backend/`: Hono + TypeScript. CoinGecko client with 30 s cache (failures never cached), `GET /api/verify`, `/api/quote`, `/api/risk`, JSON errors only.
- 43 unit tests pass (`npm test` in `backend/`): VERIFIED, IMPOSTER, UNLISTED, each risk deduction and its boundary, stablecoin rule, baseline, quote maths, parsers on real recorded responses.
- Ran locally against live CoinGecko: results in the demo table above.
- App: New trade screen (token, amount, real-coin badge, naira band with 7-day range, risk card, "Data provided by CoinGecko").
- Checked on the emulator against the local backend (`adb reverse tcp:8787 tcp:8787`):
  - Official USDT: Verified, naira band with today at 15% of the 7-day range, risk 100 Low.
  - Fake USDT: Imposter, "The real one is Es9v…wNYB", Lock disabled with "Blocked: this is not the real coin", risk 60 Medium.
  - Unlisted long-tail token: Unlisted, risk 70 Low with two reasons, Lock disabled until "I understand" is ticked.
- No key ships: the key value is in no repo file, no git history, no exported JS bundle and not in the debug APK. The header name `x-cg-pro-api-key` appears only in `backend/src/coingecko.ts` and the docs, never in `app/`, the bundle or the APK.
- Solana CLI 4.4.2 and Anchor 1.2.2 installed (for Phase 2).

### Not done
- **Backend is not deployed.** It needs your Vercel login. Commands are in `backend/README.md`. Until then `app/.env` has `EXPO_PUBLIC_API_URL=http://localhost:8787`, which only works on the emulator with `adb reverse`. After deploying, set it to the Vercel URL.
- The Lock button does nothing yet (escrow program is Phase 2). It only shows a note.
- The app was tested on the emulator against the dev server. A release APK was not built, so the "grep the built APK" check was run on the debug APK and a fresh JS bundle export. Re-run it on the release APK in Phase 8.
- Rate limiting is not needed until the faucet and practice routes exist (Phase 3 and 7). The cache is per server instance, so on Vercel it is best-effort.

### Cuts and notes
- Buyer address, expiry and the buyer's trust card are not on the New trade screen yet; they belong with the lock flow (Phases 3 and 4).
- The two "Demo:" links on the New trade screen (fake USDT, unlisted token) are shortcuts so a judge can see Imposter and Unlisted without hunting for mints.

## Phase 2: escrow program (Mon 7 Dec) - DONE

### Done
- Anchor 1.2.2 workspace in `program/`: `Trade` PDA, vault PDA, `lock` / `release` / `cancel` / `reclaim`, events `Locked` / `Released` / `Cancelled` / `Reclaimed`, errors `NotSeller`, `NotBuyer`, `NotExpired`, `InvalidAmount`, `InvalidExpiry`. Uses `token_interface`.
- Payouts move the vault's actual balance (not `trade.amount`), so a transfer-fee mint can't leave tokens stuck. Not tested with a Token-2022 mint.
- 15 tests pass on a local `solana-test-validator` (`anchor test --validator legacy` in `program/`, about 5 minutes because reclaim waits out a real 300 s expiry).
- `scripts/mint-test-token.ts` and `scripts/fund.ts`, run twice each against a local validator: idempotent, secrets written only to `backend/.env`.
- Deployed to devnet on 5 Dec 2026 (IDL published too).
- The same 15 tests pass against the program deployed on devnet (`anchor test --skip-build --skip-deploy --skip-local-validator --provider.cluster devnet`).
- hUSDT created on devnet; faucet funded with 3 SOL and 1,000,000 hUSDT, bot with 1 SOL and 10,000 hUSDT (balances confirmed over RPC). Deployer has 5.7 SOL left.

### Addresses
| What | Address |
| --- | --- |
| Program ID | `EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh` |
| Deployer / upgrade authority | `HfdrAqwotb2Je1Qh1N2DKNZpg7T3YXcaJSW4p1QMjfVr` |
| hUSDT mint (devnet) | `HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX` |
| Faucet wallet | `AQtAiEHK5etmNigaB1PbsL2xgJEWMiNUvXaK65nTigrr` |
| Bot wallet | `2EWR1bN3pXTRrwHb2UqtNoaDTR43jkigMSWCq83wWmNX` |

Keys live in `~/.config/solana/handshake-*.json` (outside the repo) and, for the program, also `program/target/deploy/` (git-ignored). Back them up: losing the deployer key means the program can't be upgraded.

### Redeploy and re-run
```bash
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:$PATH"
cd program && anchor build && anchor program deploy --provider.cluster devnet
anchor test --skip-build --skip-deploy --skip-local-validator --provider.cluster devnet
cd ../scripts && npm run mint-test-token && npm run fund      # idempotent, tops up only
```
The public devnet RPC returns 429s under load; the scripts and tests retried through them. A dedicated devnet RPC URL in `SOLANA_RPC_URL` and `EXPO_PUBLIC_RPC_URL` would make the demo steadier.

## Phase 3: DONE (5 Dec 2026)

A trade locked from the app on devnet shows on the other wallet, and cancel and reclaim both work.

### Run on the emulator (debug build, fresh install, Fake Wallet "Authorize x3", devnet)
| Check | Result |
| --- | --- |
| Install → connect → sign test message | pass |
| "Get test funds" on two accounts | 0.05 SOL + 100 hUSDT each |
| Account 1 locks 25 hUSDT (30 min) for account 2 | Locked, trade room with countdown and invite QR |
| Account 2 Home | lists "Buying 25 hUSDT" |
| Account 2 cancels | Cancelled, tokens back to the seller |
| Account 1 locks again (5 min) and waits | Reclaim disabled until expiry, then Expired |
| Account 1 reclaims | Reclaimed, seller back to 100 hUSDT |
| `handshake://trade/<pda>` deep link | opens the trade room |
| Fake USDT on the rebuilt New trade screen | Imposter, Lock blocked |
| "Scan the buyer's QR" | asks for the camera, shows the preview |

Screenshots: `docs/phase3-*.png`. Backend: 50 tests pass, and `POST /api/faucet` was run against devnet. A scan found no CoinGecko, bot or faucet secret in the repo, git history, JS bundle or debug APK.

**Not verified:** reading a real QR code with the camera (the emulator camera shows a virtual room). Pasting the address is what was tested. (In Phase 6 the scanner read an address code through the virtual camera.)

### Built
- `POST /api/faucet {address}`: 0.05 devnet SOL + 100 hUSDT. Once per address per day, plus 30 claims per hour overall. A failed send does not use up the claim. It refuses to run against mainnet.
- App: Home (balances, "Get test funds", my address QR, my open trades), New trade (buyer by paste or QR, expiry 5 min to 24 h, Lock), Trade room (status, countdown, amount, counterparty, agreed rate, real-coin badge, invite QR and share, buyer Cancel, seller Reclaim).
- Account switcher, shown when the wallet authorizes more than one account, so one phone can play both sides.
- On lock the seller's phone saves the `/api/risk` baseline in AsyncStorage under the trade PDA.

### Decisions
- Anchor client: `@anchor-lang/core` 1.2.2, the current name of `@coral-xyz/anchor`. Codama was not needed. It took two fixes: a `Buffer.subarray` patch for Hermes (`app/polyfill.js`) and a Metro stub for the `fs` import in that package (`app/metro.config.js`).
- The program stores no reference token or rate, so both go in an SPL Memo in the lock transaction: `handshake:v1;ref=<mint>;ngn=<rate>`. Both phones read it from the trade's first transaction. The program is unchanged. The memo is the seller's statement: nothing on chain checks the rate against CoinGecko.
- The agreed rate is the one on screen when Lock is pressed; the quote refreshes every 30 s.

## Phase 4: DONE (5 Dec 2026)

The Trade room has a live watchdog and a trust card for the other party. New trade shows the buyer's trust card.

### Fixed from Phase 3
Reopening the app with a wallet connected **crashed the home screen**. Phase 3 was only tested on fresh installs. wallet-ui 4.4.1 saves each account's `address` as a string and only restores `publicKey` as a key object. `app/features/wallet/authorization-cache.ts`, passed to `MobileWalletProvider`, restores both. Retested: clean install, connect, sign, force-stop, reopen, sign again, then lock.

### Run on the emulator (debug build, devnet, live CoinGecko data)
| Check | Result |
| --- | --- |
| Trust card, active mainnet wallet `DrjniB6U7Ugi1rZZ1b5Xs9pffJ1EfhGijhC6Ms8ujgLe` | 30+ days, 449,497 trades, +$3,586,490 realised, 0% High-risk holdings |
| Trust card, empty address `GTa4QSysJB44EM2Yur6ZemhaaL8KhztpgosgGUu8nKRH` | "New wallet: no trading history" |
| USDT trade locked from the app | naira price only; value and last-checked time updated by themselves |
| Unlisted long-tail trade (`4nud…pump`) locked from the app | price, liquidity, top holders and authorities all shown and updating |
| Polling | 2 checks in 70 s on screen, 0 in 75 s in the background, 1 on return, 0 after cancel |
| Price alarm, as buyer (trade locked by a script with an agreed rate of ₦1,500 for USDT) | alarm shown, one history entry across polls, baseline taken on first view |

Only `PRICE_MOVE` has been seen on the emulator. `LIQUIDITY_PULLED`, `WHALE_SELLING` and `AUTHORITY_CHANGED` are covered by unit tests with recorded data, not by a live event. Backend: 88 tests pass. Screenshots: `docs/phase4-*.png`.

### Built
- `POST /api/watch` (`backend/src/watch.ts`) and `GET /api/wallet` (`backend/src/wallet.ts`).
- App: watchdog panel (polls every 30 s only while the room is focused, the app is in front and the trade is locked), alarm history per trade in AsyncStorage, trust card.

### CoinGecko endpoints added
Checked against the published reference pages and with live calls (the docs MCP was not available).
| Use | Endpoint | Note |
| --- | --- | --- |
| Trade count, realised PnL | `/onchain/wallets/{address}/pnl?networks=solana&per_page=300` | Analyst plan |
| Wallet age | `/onchain/networks/solana/wallets/{address}/trades?from&to` | 30-day windows at most; `to` must not be in the future |
| Holdings | `/onchain/wallets/{address}/balances?networks=solana` | |
| A baseline pool that left the token's list | `/onchain/networks/solana/pools/{pool}` | |
| Watchdog holders | `.../top_holders?holders=40` | pool accounts are labelled `LP` |

### Decisions
- **Differs from CLAUDE.md:** the whale rule skips holders labelled `LP`. A pool's balance falls whenever people buy; the liquidity rule covers pools.
- A baseline holder missing from the top 40 counts as selling only if the smallest listed balance proves a drop of 10% or more.
- Liquidity is compared on the same pool as at lock.
- Only the seller's phone has the baseline from lock. Any other phone takes one when it first opens the locked trade, and the panel says so.
- Wallet age looks back 12 windows of 30 days and reads "N+ days" when it may be older.
- Trades = the larger of summed buys and sells from PnL (each swap appears on both sides).
- High-risk share: SOL and official USDT/USDC count as safe, the 6 biggest other tokens are scored, and the share is of the value checked.
- The agreed rate is labelled as what the seller recorded, since nothing on chain proves it came from CoinGecko. The watchdog compares it with the live rate on both phones.

## Phase 5 and the design port: DONE (5 Dec 2026)

The four forced alarm types each ring the emulator, and both actions (re-quote and walk away) work against devnet.

**Limit:** the watchdog only runs while the trade room is open and the app is in front (background watching is out of scope). A real alarm therefore cannot wake a phone whose app is in the background. The background notification was exercised with the developer test button only.

### Run on the emulator (debug build, devnet, live CoinGecko data)
| Check | Result |
| --- | --- |
| Clean install: permission explanation, then connect, sign test message, force-stop, reopen | pass |
| Channel `handshake-alarm` (read with `dumpsys notification`) | max importance, bundled sound, custom vibration, alarm audio usage |
| Forced price move, liquidity pulled, whale selling, authority changed | each opens the full-screen sheet, starts looping audio and vibration, posts a notification with its own title |
| Silence, then close | audio and vibration stop; the notification is dismissed |
| Re-quote: seller offers from the sheet, buyer accepts in the trade room | new naira amount shown as signed by both; the watchdog compares against the new rate |
| Walk away as buyer | cancel transaction confirmed on devnet |
| Walk away as seller | explains: ask the buyer to cancel, or wait for expiry and reclaim |
| "Send a notification in 10 s", app in the background | posted on the alarm channel; the system played it and vibrated |
| Tap that notification, app in the background | opens the trade room with the alarm sheet |
| Tap it after the app process was killed (`am kill`) | same, and the opening animation is skipped |
| Opening animation on a normal launch (screen recording) | plays and hands over to Home |
| Dark mode, Home and trade room | pass |

Audio was confirmed from Android's audio and notification logs, not by ear. Screenshots: `docs/phase5-*.png`. App: `tsc`, lint, Prettier and 8 unit tests (`npm test` in `app/`) pass. A scan found no CoinGecko, bot or faucet secret in the repo, git history, a fresh JS bundle or the debug APK. The backend did not change.

**Not verified:** a physical phone; a release APK (in the debug build the dev client shows a blank loading screen before the opening animation); real (not forced) liquidity, whale and authority alarms; reduced motion; Do Not Disturb; the "Not now" path of the permission sheet.

### Built
- Alarms: Android channel, permission explanation on first launch, full-screen sheet with looping sound and vibration, notification tap routing.
- Re-quote and walk away from the sheet; re-quote and accept from the trade room.
- Developer test: in the trade room, press and hold the "Watchdog" title for about a second. It forces any of the four alarms or sends a delayed notification. Forced alarms go through the real alarm pipeline and their messages start "Test alarm:".
- Design port from `design/` (not committed): tokens in light and dark, Inter and JetBrains Mono, components in `app/components/ds/`, restyled Home, New trade and trade room, new icon, splash and opening animation. `node scripts/make-app-assets.mjs` regenerates the icons and the alarm sound.

### Decisions
- **Re-quote is two signed transactions.** The program stores no rate, so each side sends a zero-lamport transfer to the trade address with a memo `handshake:v1;requote;trade=<pda>;ngn=<rate>`. A rate is agreed once the seller and the buyer have both signed the same value. Offers lapse after 15 minutes, signatures from anyone else are ignored, and the program is unchanged. Each offer or acceptance costs a network fee. Nothing on chain checks the rate against CoinGecko, and `release` does not depend on it.
- A buyer can make a first offer only from the alarm sheet; the seller can also do it from the trade room.
- The developer test switch ships in the app, so a judge can hear an alarm without waiting for the market.
- **Differs from CLAUDE.md, following the design:** for USDT/USDC the risk card is hidden when there is nothing to report.
- The rate band is hidden for an Imposter token, so a blocked copy never looks tradeable.
- The 7-day range on the rate band is naira per $1, which is what the backend returns.
- When risk checks are missing and nothing was deducted, the app says "Not fully checked" instead of showing a score.
- The release QR component from the design is left for Phase 6. No Seeker badge (out of scope).

## Fix: risk score with no data (5 Dec 2026)
`/api/risk` returned 100 (Low) for an address CoinGecko knows nothing about. **Differs from CLAUDE.md:** when none of the checks can run it now returns `score: null`, `level: "Unknown"`. Checked against the local backend and on the emulator (the card shows "Not fully checked" with no score). Backend: 93 tests pass.

## Phase 6: release handshake: DONE (5 Dec 2026)

Tokens moved to the buyer after the seller's camera read the buyer's signed code and every check passed. Every bad-payload test is refused.

### Run on the emulator (debug build, devnet, Fake Wallet)
The "camera" is the emulator's virtual scene: a screenshot of the buyer's QR was placed on its wall and read through the real scanner.

| Check | Result |
| --- | --- |
| Buyer, "Show release QR" | one wallet request to sign 3 messages; QR with countdown |
| 90 s later | the code on screen changed by itself, with no wallet request |
| Seller scans a code forged for this trade with another key | only "Signed by the buyer's wallet" fails; Release disabled |
| Seller scans the buyer's code | all six checks pass; Release enabled with a countdown |
| Same code left on screen past 120 s | "Made in the last 2 minutes" fails; Release disabled again |
| Seller scans the second (rotated) code and releases | transaction confirmed; buyer 100 → 125 hUSDT; both sides show Released |
| A separate seller (script with its own key) releases while the buyer's code is on screen | the code screen closes and the room shows Released |
| Buyer declines in the wallet | plain message, "Sign a new code" |
| Expired trade | seller sees Reclaim, with Scan to release below; reclaim worked |
| Clean reinstall: "Not now" on notifications, connect (one account), sign test message, force-stop, reopen | pass |

22 app tests pass (14 for the release code: valid, wrong signer, wrong trade, expired, tampered signature, redated, closed trade, malformed text, rotation). Screenshots: `docs/phase6-*.png`. A scan found no CoinGecko, bot or faucet secret in the repo, git history, a fresh JS bundle or the debug APK.

**Not verified:** two physical phones with a real camera; any wallet other than Fake Wallet; a release APK.

### Built
- `app/features/release/release-qr.ts`: the message, the payload and every check, with no React Native imports.
- Buyer: signs through `signMessages`, shows the QR. Seller: scanner, a checklist naming whichever check failed, then Release.
- `buildRelease` in `app/features/escrow/escrow-client.ts`.

### Decisions
- **One wallet approval signs three codes**, dated 90 s apart, so the wallet doesn't reopen at every refresh. They stay in memory and each is shown only in its turn. After about 4.5 minutes the buyer signs again.
- A code is accepted when its time is within 120 s of the seller's clock, either way. Phones whose clocks differ by more than that will refuse each other.
- The checks run again, against a fresh read of the chain, at the moment Release is pressed.
- **The check lives in the seller's app.** The program never sees the QR: `release` needs only the seller's signature, and can only pay the trade's buyer.
- Release is still offered after expiry, because the program allows it until the seller reclaims.
- **Cut:** the design asks for raised screen brightness while the code shows. That needs another native module, so it was left out.

### Found while testing
The first build of the seller screen crashed on opening the trade room: the React Compiler reads `scan.data!.text` inside a handler while rendering. Avoid non-null assertions on possibly missing values in handlers.

## Phase 7 practice bot and rug replay (5 Dec 2026) — DONE

- **Practice trade.** The bot verifies the USDT reference through CoinGecko, gets the naira rate and locks 25 hUSDT to the buyer on devnet. Open the Practice trade shortcut again to resume an eligible open trade. The buyer signs the same short-lived release payload used for in-person trades. The bot checks it against the on-chain buyer before signing release.
- **Rug replay.** The standalone screen and the practice watchdog play ten readings from the February 2025 LIBRA collapse. CoinGecko supplies the price candles and the trades used to locate archived Solana vault balances. The replay estimates pool liquidity from those balances and CoinGecko prices, with USDC valued at $1. Historical holder and authority readings are unavailable. [Recording method and sources](backend/README.md#libra-replay)
- **Android and devnet.** Reinstalled the debug APK, cleared Handshake’s app data and connected with Fake Wallet. The practice replay opened the liquidity alarm. The standalone replay opened both the price and liquidity alarms and finished all ten readings. Fake Wallet signed one release message and the app showed Released. After a force-stop and relaunch the connected buyer displayed 25 hUSDT. Devnet transaction balances independently confirmed the buyer’s balance moved from 0 to 25 hUSDT. [Devnet release transaction](https://explorer.solana.com/tx/4VrmZGWE2cGrPobiErh4L7DQ78CM6L56pgmPmvnbZTF4hyoVTJqnw9D2eB1LhGHcUbjp9jfpg9UK7RyXYPjQv5Vd?cluster=devnet)
- **Checks.** App type check, lint, formatting and 22 tests passed. Backend type check and 100 tests passed, including refusal of forged, expired, cross-trade and closed-trade release codes. Recorder type check passed.
- **Test setup.** The updated backend ran on loopback port 8788, with the emulator’s port 8787 forwarded to it. Practice rate limits remain per server instance. Deployment, a release APK and physical-device testing remain open.

## Vercel build and runtime fixes (5 Dec 2026)

Vercel selected the route factory in `src/app.ts` and its TypeScript 7 build failed with `TS2688`. Renamed the factory file to `src/routes.ts` so Vercel discovers `src/index.ts`, and pinned the backend to TypeScript 6.0.3. The Vercel dry run confirmed that local environment files are excluded. A clean local Vercel production build passed.

The public deployment built successfully, but Vercel's Node runtime returned HTTP 500 because it could not resolve the extensionless imports in the compiled JavaScript. The backend now checks imports with TypeScript's NodeNext mode, uses explicit JavaScript import paths and marks JSON imports with attributes. Compiled code started under plain Node in an isolated copy of the function package. Health, quote with a mocked CoinGecko response, and the bundled LIBRA replay worked. Faucet and practice rejected empty requests before any transaction. The backend and recorder type checks and all 100 backend tests passed. The public alias needs a redeploy and live verification. [Public health endpoint](https://handshake-api-seven.vercel.app/api/health)

The redeploy still returned HTTP 500 with `ERR_REQUIRE_ESM`: `rpc-websockets` (used by `@solana/web3.js`) `require()`s `uuid` 14, which only ships ES modules. The isolated check above missed it because local Node allows that. Reproduce it with `node --no-experimental-require-module`. Fixed with an npm override that pins that nested `uuid` to 11.

**Live API verified after the second redeploy (5 Dec 2026):** health; verify (USDT verified, fake USDT imposter, long-tail token unlisted); quote; risk; watch (price alarm); wallet card for a wallet with no history; LIBRA replay (price and liquidity alarms); rejected bad requests; faucet (sent, then 429 on the second claim); practice start; refusal of a forged release code; practice release (25 hUSDT arrived and the trade account closed). Run from a script, not from the app.

**App against the live API (5 Dec 2026, debug build on the emulator, Fake Wallet):** `app/.env` (not committed) now has `EXPO_PUBLIC_API_URL=https://handshake-api-seven.vercel.app`; Metro restarted with `--clear`, the local server stopped and the emulator's 8787 forward removed. Faucet sent funds; the practice bot locked 25 hUSDT; the replay raised `PRICE_MOVE` and `LIQUIDITY_PULLED` and reached reading 10; signing released the trade (balance 100 → 125 hUSDT). New trade showed Verified USDT with its rate, and the demo fake USDT was blocked. The standalone replay loaded. The app was not reinstalled or its data cleared.

## Phase 8 hardening and release APK (5–6 Dec 2026) — DONE

### Fixed
- **Release failed after signing (release build).** The wallet can hand back a signature while Handshake is still behind it, and Android refuses a background app the network (`resolv: network access blocked` in logcat). The practice release failed with "Could not reach the Handshake server". It now waits until the app is in front and retries a request that got no answer; background polling stops too (`focusManager`). Retested with the wallet held open for 30–45 s.
- **Sign In (wallet tools) never worked:** "Cannot read property 'host' of undefined". The library reads `window.location` when no domain is passed. It now passes one.
- Requests to the backend had no timeout. They now give up after 45 s, and a reply that can't be read is an error.
- Wallet and devnet errors (no wallet installed, declined, 429, offline, expired transaction) now read as sentences (`utils/format-error.ts`).
- Home no longer says "No open trades" under "Couldn't read trades from devnet". The trade room says so when a closed trade's history can't be read.
- Practice shows its three steps, says what to do in the trade room, and confirms completion.
- The alarm sheet now shows the CoinGecko credit even while the current rate is loading.
- The replay advances every 2 s, as briefed. `AppConfig.uri` is the API's address instead of `example.com`. The wallet identity is still name only: adding the address made Fake Wallet show "Verification failed".

### Checks
App type check, lint, Prettier and 27 tests passed; the 100 backend tests passed (backend unchanged). No CoinGecko, bot or faucet key in the repo files, git history or release APK.

### Release APK on a wiped emulator (Fake Wallet, live API, devnet)
Built with `assembleRelease` for arm64-v8a, armeabi-v7a and x86_64 (about 130 MB), signed with the **Android debug key**. Final build SHA-256 `e5e680cd70479c9d26135a8134a4b383323c42417b1a1dd1683fe0b25e728869`.

| Check | Result | Build |
| --- | --- | --- |
| Install, connect, faucet, practice, replay (`PRICE_MOVE`, `LIQUIDITY_PULLED`), release; balance 100 → 125 hUSDT | pass | after the network fix |
| Replay alarm: audio playing, repeating vibration, max-importance notification (checked with `dumpsys`) | pass | first release build |
| Fresh install, connect, practice, replay, release | pass | one message-only change later |
| Fresh install, connect, Sign In, sign test message, practice release (replay not replayed) | pass | final |
| No wallet installed; connect declined; signature declined; offline home, practice and New trade | readable messages | first release build |
| Send transaction (wallet tool) | pass when approved promptly; failed once after about 50 s in the wallet (expired) | after the network fix |
| Verified USDT with 7-day range; fake USDT blocked; unlisted token; trust card for an active wallet | pass | after the network fix |
| Real lock, live watchdog, re-quote offer, reclaim after expiry | pass | after the network fix (reclaim one build later) |

Against the live API, verify, quote, risk, watch and the wallet card gave the same results on two runs.

## Phase 9 README and submission assets (6 Dec 2026) — DONE

- `README.md` written (judge quick start, CoinGecko endpoint table, Solana Mobile flows, devnet and reference tokens, setup, limitations), with four screenshots from the release build. `app/README.md` and both `.env.example` files updated.
- `docs/demo-script.md`: a 2:55 script in the briefed order. The video is not recorded, and nothing in it has been rehearsed on two devices.
- `scripts/sign-apk.sh` signs the release APK with the owner's key, kept at `~/.handshake/release.keystore`. **Back up that file and its password.**
- Public repository: https://github.com/EmekaManuel/handshake
- Release: https://github.com/EmekaManuel/handshake/releases/tag/v1.0.0, `handshake-v1.0.0.apk`, SHA-256 `d5309a421ee49c94a6caac9fbbd04e85cd877544f59830a39bdd8b4b825acc5a`, signing certificate SHA-256 `4114b3074555ae0284ec5bee05264fd1c93df35a4971e8db06e27ff7169b0cdb`. The app code is that of `d984f38`.

### Checks
| Check | Result |
| --- | --- |
| Signed APK (the file in the release, by digest) installed fresh on the emulator: notifications, connect, faucet, practice, replay (`PRICE_MOVE`, `LIQUIDITY_PULLED`, reading 10 of 10), release | pass |
| Fresh local clone: backend 100 tests and type check; app 27 tests and type check; scripts type check | pass |
| Fresh local clone: `anchor keys sync` with a new wallet, `anchor test --validator legacy` | 15 pass |
| Fresh local clone: `expo prebuild`, `assembleRelease` | pass (about 19 min) |
| Release page and APK link reachable without signing in | pass |
| Secrets: every git object (19 commits, unreachable ones included) searched for the real keys, tokens and keypair files, plus common secret patterns | nothing found; the long base58 strings are public transaction signatures |

gitleaks is not installed, so the scan was a script over `git cat-file --batch-all-objects`. Fake Wallet was already on the emulator; its install command was not rerun.

## Welcome and home redesign (6 Dec 2026) — DONE, not yet released

- **Welcome** (`design 2/`, before a wallet connects): a brand-green hero with the mark and three chips, the headline, three steps, Connect wallet and Check a token first. On a cold start with no wallet the splash ground shrinks into the hero and the mark grows into its mark.
- **Home** (`design/`): wallet pill opening a sheet (address, accounts, disconnect, wallet tools), balance with Get test funds and Receive tiles, snackbar for the faucet, pull to refresh, trade list with an empty state, "Try it risk-free" rows.
- Differs from the design: the fair-rate chip shows a number only when CoinGecko has answered, and then the screen carries the credit. The art stays 390 dp wide on wider screens. Home does not collapse "Try it risk-free" after a real trade: the brief wants both buttons there.

Checked on a release build on the emulator (Fake Wallet): fresh install, splash into hero, connect, faucet snackbar, Receive sheet, disconnect, sign test message from the wallet sheet, a practice lock shown on home, the replay screen, dark mode for welcome and home; app type check, lint and 27 tests. Not rerun on this build: practice release, a real two-wallet trade, a screen shorter than 700 dp, reduced motion.

## v1.0.1 release (6 Dec 2026) — DONE

Release: https://github.com/EmekaManuel/handshake/releases/tag/v1.0.1, `handshake-v1.0.1.apk`, versionCode 2, SHA-256 `6e813b71dbec4c957c11af342069bff312409597d8e0284b2c8517742dc5b4a0`, signed with the same key as v1.0.0.

| Check | Result |
| --- | --- |
| 1.0.1 build (debug-signed) fresh on the emulator: notifications, welcome, connect, practice, both replay alarms, release; empty crash log | pass |
| Signed 1.0.1 installed over signed 1.0.0: updates, wallet stays connected, new home shows | pass |
| The three real keys searched for in the signed APK; no CoinGecko host or key header in it | nothing found |

Switching the emulator between light and dark while Fake Wallet was open to authorize failed that one connection; connecting again worked.

## Phase 2 Prompt 11 — background alarms (6 Dec 2026)

- Kept the API on Vercel. Cloudflare D1 stores registrations, limits, alarm state and Expo delivery receipts. A Cloudflare Worker calls the protected watchdog endpoint every minute.
- Each party signs once per trade and device to register their push token. The scheduler checks the devnet escrow, uses the existing watchdog rules, and re-arms a signal after five continuous clear minutes. It removes closed trades and devices Expo reports as unregistered.
- The trade room registers after lock or join. Tapping a push opens the room and alarm sheet using the notification's message, including on cold start. Long-press **Background alarms** to schedule a private LIBRA replay alarm for that device. The first scheduler check after the ten-second delay sends it.
- Local checks passed with 107 backend tests, 29 app tests, both type checks, Expo lint and Prettier. SQLite tests cover registration, deduplication, replay and cleanup. A mocked Expo HTTP test verifies the delivery payload. Android JavaScript export passed.
- Firebase and Expo FCM credentials and a Cloudflare D1 database are still needed. The backend and scheduler must be deployed and the new APK installed before the locked-phone acceptance test. [Setup and test steps](docs/background-alarms.md)

## Phase 2 Prompts 12–16 (6 Dec 2026)

- **Widget API.** `/api/widget` serves the USDT/NGN rate, seven-day range, 24-hour change, timestamp and attribution. Market data caches for 60 seconds. The optional trade parameter reads live devnet escrow state and the latest scheduled watchdog verdict from D1. The launcher widget was built later the same day (see v1.0.2 below).
- **SKR.** New Trade accepts SKR as a mainnet reference token and uses its own CoinGecko NGN range. Escrow still locks test hUSDT on devnet. Tests check the official listing contract and the quote range. The Genesis badge was added in v1.0.2 (see below). [Solana Mobile](https://solanamobile.com/skr) · [CoinGecko](https://www.coingecko.com/en/coins/seeker)
- **Trader feedback.** The feedback file is ready for the real Lagos trades. The fix pass is waiting for the observations.
- **Store assets.** Prepared listing copy, a 512 px icon, a 1200 × 600 banner, four preview images, privacy notice and release metadata. Local Android SDK verification matched the existing signed v1.0.1 APK. Publisher setup, the widget screenshot and a signed Phase 2 build remain open. [Listing packet](dapp-store/README.md)
- **Checks.** 110 backend tests and 29 app tests passed with type checks and lint. Local listing dimensions, the APK signature and digest, and the configured-secret scan passed. The Android socket was blocked, so the new clean-device run remains open. [Checklist and handoff](docs/phase2-checks.md)

## v1.0.2: widget, Seeker badge, Phase 2 clean-device run (6 Dec 2026)

- **Deployed** the backend to Vercel before building: `/api/widget` and the new `/api/seeker` answer 200 at the public URL. `/api/seeker` returned `seekerVerified: true` for a known Seeker Genesis Token holder and `false` for a fresh wallet, using `@solana-mobile/skr-genesis-token` 1.0.1 against mainnet.
- **Widget.** `react-native-android-widget` 0.26.1 installs and builds on Expo SDK 58. Two sizes (2x2, 4x2) read `/api/widget` and follow the trade last opened while locked. Found on the emulator: the widget drew blank because the React Compiler rewrote the widget files ("Invalid Hook Call" in the log); `'use no memo'` at the top of both files fixed it.
- **Seeker badge.** The trust card shows "Seeker verified" with a line saying it does not mean the person is trustworthy.
- **Credit wording** is now "Data provided by CoinGecko" everywhere in the app, backend and docs.
- **Demo token.** The unlisted chip is Wrapped NEAR (UNLISTED, risk 100). The old pump.fun token is no longer used in the app.
- **Fixed while testing:** an unlisted token priced far from $1 showed the naira-against-dollar 7-day range beside its own rate, which made the marker meaningless. The range now shows only for tokens with their own history or worth about $1. The trust card said "No trades in a year" beside "38 trades"; it now says "Over a year" for wallets with trades but none in the lookback.

### Clean-device run (wiped emulator, release APK, Fake Wallet, live API, devnet)

| Check | Result |
| --- | --- |
| Clean install, connect, sign | passed |
| Faucet | passed for one wallet (100 hUSDT, 0.05 SOL); a second wallet was not run |
| Practice trade: bot lock, replay alarms (price, liquidity), sign, release | passed |
| Lock a real devnet trade to a Seeker holder; trust card, badge, watchdog | passed |
| Fake USDT | Imposter, Lock disabled; SKR Verified; Wrapped NEAR Unlisted |
| Offline | readable error on Practice; New trade showed cached checks |
| Widget, both sizes, no trade and "Locked, watching" | passed on one emulator launcher |
| Credit visible on welcome, New trade, trade room, replay alarm | passed |
| Locked-phone alarm | **not run**: needs Firebase, Expo and Cloudflare set up |
| Release by camera scan | not rerun (no second screen); it passed in Phase 6 |

## Phase 3 Prompt 17: plain language (6 Dec 2026)

- **Copy audit** is in [docs/copy-audit.md](docs/copy-audit.md): every screen, sheet, alarm, notification, widget string and error, with current and new text. The audit table was applied in the same pass, not shown first.
- **Glossary applied.** Wallet and network errors now show a short message with what to do next; the raw error sits behind a closed "Details" toggle (cards and snackbar). Alarm, risk and trust warnings say what happened and what to do. New shared pieces: `utils/market-copy.ts` (alarm and risk wording, also used by the widget), `utils/format-error.ts`, `components/ds/disclosure.tsx`.
- **First-run guide:** three steps after the welcome screen once a wallet connects, skippable, never shown again once done, reopenable from the wallet menu → Settings → "How Handshake works". The last step offers a practice trade.
- **"What does this mean?"** rows sit next to the risk card, trust card and 7-day rate range.
- **Checks:** 30 app tests, 112 backend tests, both type checks and `expo lint` pass. A grep of the app source for the banned words (escrow, PDA, mint, authority, liquidity, devnet, lamports, signature, base58, RPC, slippage, on-chain, program) finds them only in code identifiers and internal error strings that the error mapper translates; none in text shown on a screen.
- **Not yet done for this prompt:** the before/after screenshots and the clean-device re-run on the Phase 3 build. Prompts 18 (any token) and 19 (trade link preview) are not started.

## Phase 3 Prompt 18: pay with any token (6 Dec 2026), built, not yet run on a device

- **Decision:** the escrow program needs no change. SOL locks as wrapped SOL: one transaction creates the seller's wrapped-SOL account if needed, moves the SOL in, syncs it, then locks. Only a receiver can turn wrapped SOL back into SOL. So: **reclaim** unwraps in the same transaction (the seller signs it); on **release** and **cancel** the other person receives wrapped SOL, and Home shows a "SOL waiting for you" card with a "Turn into SOL" button. Chosen over a program change to avoid a redeploy; the cost is one extra tap for the receiver.
- **Backend:** `GET /api/holdings?address=` lists the wallet's priced coins with naira values, USDT, USDC, SOL and SKR first. `/api/quote` now carries a "can you sell it?" line for non-stablecoins: trade value over 2% of the biggest pool warns, over 10% blocks, no pool says it can't tell. Official USDT and USDC are skipped. 117 backend tests pass.
- **App:** New trade has a coin picker (USDT, SOL and SKR always offered, other held coins with "You hold … · ₦…", "Paste a coin address" last). The sellability line sits on the risk card, and Lock is blocked above 10%. Coin names and decimals follow the trade's coin everywhere (practice USDT or SOL). Type check and lint pass.
- **Limits:** the picker reads mainnet holdings, because a devnet wallet holds only practice coins. Holdings CoinGecko can't price are not listed; paste their address to get the "not listed" flow. The "devnet" explanation is one line under the amount ("You lock practice SOL. CoinGecko prices real SOL.").
- **Needs before it counts as done:** deploy the backend, then lock and release SOL on the emulator, check an oversized amount is warned and blocked, and watch a SOL trade. None of that has run yet.

## Phase 3 Prompt 19: trade link preview and Blink (6 Dec 2026), deployed and checked live

- **What it is:** each trade has a link, `<API>/api/actions/trade/<trade>`, which the app's Invite QR and Share message now use. One URL, two faces: a chat app (WhatsApp, Telegram, X) or browser gets a page with a preview card (title "25 USDT locked for you", naira value at the agreed rate, today's rate, seller's trading history line, a status pill, "Data provided by CoinGecko"), an "Open in Handshake" button and a "See this as a Blink" link; a Blink client (Accept: application/json) gets a Solana Action with "Open in Handshake" and "Cancel trade". Spec: [solana.com/docs/advanced/actions](https://solana.com/docs/advanced/actions); tester: [dial.to](https://dial.to).
- **Cancel is the only on-chain button, on purpose.** Release needs the seller to scan the buyer's signed QR in person, so a link can't safely do it. `POST …/cancel {account}` returns an unsigned cancel transaction only when the account is the trade's buyer (otherwise 403 with a plain message). The transaction is built from the same instruction the app uses.
- **Routes:** `GET|OPTIONS /api/actions/trade/:trade`, `GET …/image.png` (1200×630, drawn on the server with embedded Inter), `POST …/cancel`, `GET /actions.json`. CORS per spec. Unknown addresses are 404; errors are `{message}` for Blink clients. Finished trades show "Trade finished" with how they ended (released, cancelled, time ran out) and no buttons. Cards are cached 15 s, per-address rate limits apply.
- **Checked locally against devnet (3 real open trades):** `actions.json`, OPTIONS, JSON for an open trade, HTML with Open Graph and Twitter tags for a WhatsApp user agent, the PNG (viewed), 404 for an unknown address, cancel as the seller (403), with a bad account (400), as the buyer (200; the transaction simulates with no error on devnet). 124 backend tests pass, both type checks and lint pass. Found and fixed one bug on the way: an address with history but no trade (the System Program) showed "Trade finished"; it now needs the last transaction to have run the escrow program.
- **Deployed to https://handshake-api-seven.vercel.app and checked live** with the same calls (all passed). The live check caught a bug the local run couldn't: a 15 s shared cache served the JSON to crawlers, which would have broken the chat preview. The route is now `no-store` with `Vary: Accept, User-Agent` (the server keeps its own 15 s card cache). Cancel for the buyer returns a transaction live; the preview PNG takes about 3 s cold.
- **Not yet checked:** a real WhatsApp preview, dial.to unfurling (it blocks curl, so it needs a browser; some clients only unfurl registered domains), and signing the cancel from the buyer's wallet. Optional per the brief: cut first if time runs short.

## Phase 3 fixes after the first emulator run (6 Dec 2026)

- **Coin picker is a select:** one closed field with the chosen coin and a chevron; tapping it opens a "Choose a coin" sheet. Not yet seen on a device.
- **"hUSDT" keeps its name, with an explanation:** a small info icon beside it (Home balance, New trade amount) opens "What is hUSDT?": test money on Solana's practice network, no real value, while CoinGecko still prices the real coin. (An earlier pass renamed it "practice USDT"; reverted at the user's request.)
- **SOL 7-day range:** the quote used a chart only for SKR, so SOL showed "No 7-day prices". SOL now uses CoinGecko's `solana` chart (checked against real data: ₦73,233 to ₦100,442). Other coins still show no range, and the line now says "We don't have a 7-day range for this coin" instead of claiming no prices exist.
- **SOL risk card:** the "top 10 holders own 60%" and "pool is new" deductions came from exchange and pool accounts and a recently created top pool, not from anything wrong with SOL. Wrapped SOL now skips those and the sell-share rule like USDT/USDC do, and keeps the liquidity rule (a deliberate deviation from the brief, which only names stablecoins). Real data: SOL scores 100, Low, no reasons.
- **Watchdog on SOL trades:** the whale-selling rule read the same exchange and pool accounts, so it could have cried wolf. For wrapped SOL the watchdog now does not fetch holders, skips that rule and doesn't count it as a missing check; price, liquidity and authority checks stay. The panel hides the Big holders row and says why. Two new tests; 128 backend tests pass. Needs a backend deploy and an emulator look.

## Background alarms: set up and tested on the emulator (6 Dec 2026)

**Set up (all by CLI except where noted):** Firebase project `handshake-p2p-7f3a` with the Android app `com.handshake.p2p` (`app/google-services.json`, git-ignored); Expo project `@emekamanuel/handshake` (`owner` and project ID in `app.json`, a minimal `eas.json` so `eas credentials` runs); Cloudflare D1 `handshake-watch` with the schema applied; Worker `handshake-watch-scheduler` deployed with the every-minute cron; Vercel redeployed.

**Where each secret lives (names only):**
- Vercel production: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_D1_API_TOKEN` (added by the user), `WATCH_CRON_SECRET`.
- Worker secret: `WATCH_CRON_SECRET` (same value; generated into `~/handshake-secrets/watch-cron-secret`, outside the repo).
- Expo credentials: the FCM V1 service account key (file kept at `~/handshake-secrets/fcm-service-account.json`).
- `EXPO_PUSH_ACCESS_TOKEN` not set (enhanced push security is not on).

**Tested on the emulator (Google APIs image, Fake Wallet, devnet):**
- Registration: the wallet signs one message and the app stores the buyer's registration (checked in D1 with an Expo push token).
- A queued test alarm ("Replay · Harder to sell") was delivered by Firebase while the screen was off; tapping it opened the alarm sheet marked "Replay test".
- After `adb shell am kill`, a second alarm was delivered and Android started a fresh app process for it (notification posted after the kill).
- The cron runs every minute: the runner's next-check time in D1 advanced on every minute.

**Not verified:** a physical phone; the force-stop case (Android blocks push until the app is relaunched); Expo push receipts; `wrangler tail` printed no events even though ticks ran; that the FCM v1 API is enabled beyond the fact that delivery worked; that the alarm audibly rang (to be confirmed by a person).

**Problems met:**
- Wrangler's saved login had no D1 permission (error 10000); logging in again fixed it. The Cloudflare account needed a `workers.dev` subdomain before a cron schedule would register; the first deploy left the schedule unapplied until `wrangler triggers deploy` re-applied it.
- `brew install --cask google-cloud-sdk` failed (a broken Python 3.15 from Homebrew), so gcloud was skipped and the FCM key was generated in the Firebase console.
- The first FCM key was pasted into the chat. It was rotated (a new key is the one in use). **The old key (ID starting `673bbf4`) still needs deleting in the Firebase console.**
- Fake Wallet makes new keys each time it restarts, so an old authorization crashes it with "Unknown public key for signing request". Disconnect and reconnect after any emulator restart.
- The first registration attempt showed "Couldn't connect" (twice, right after returning from the wallet); Retry succeeded. The cause was not confirmed. The app now retries a network failure twice, 2 seconds apart, before showing the error. The signed proof is saved before the request, so a retry never asks the wallet again. Typecheck and the 30 app tests pass; the retry itself has not been seen on a device.

**Also tested on the emulator in this build (SOL trade and widgets):**
- A 5-minute SOL trade locked with wrapped SOL, the risk and watchdog cards showed the SOL-specific wording ("We don't watch big holders for SOL"), and the 7-day range line appeared for SOL.
- Reclaim after expiry unwrapped to SOL in the same transaction; the "SOL waiting for you / Turn into SOL" card unwrapped leftover wSOL.
- The hard block on an imposter token disabled Lock.
- The trade link preview and Blink: the WhatsApp preview works, and the Blink opened on dial.to. The Blink's cancel-with-wallet step was not signed.
- Widgets (small and medium, light and dark): "No open trade" and "Locked · watching" match the mockup in `design/`.
- **Not seen:** the widget's orange Alarm state. Replay and test alarms are deliberately excluded from the widget verdict, so only a real live alarm (a 3% rate move, a pulled pool and so on) can show it. A test alarm did produce the notification but left the widget on "All clear", which is the intended behaviour.
- **Open:** widget preview images for the picker are not added yet.

## v1.1.0 release candidate and judge-ready README (6 Dec 2026)

**Built:** `app-release.apk` v1.1.0 (version code 4), all four ABIs, 164 MB, from the README's release command. Not yet signed with the release key (`bash scripts/sign-apk.sh` needs the keystore password) and not yet on GitHub.

**Clean-device checklist on v1.1.0** (Handshake uninstalled, Fake Wallet data cleared, same emulator):
1. Install, welcome, notification prompt, connect, sign: pass. First-run guide (3 steps, Skip, "Try a practice trade"): pass.
2. Faucet: pass (100 hUSDT, 0.05 SOL). A second, fresh wallet was funded through the live API the same day.
3. Practice trade: pass (bot locked 25 hUSDT, trust card, alarm sign-up on the first try).
4. Replay alarm in the foreground: pass. On a real trade, Re-quote sent an offer transaction and Walk away explained the seller's options: pass.
5. Background test alarm with the app killed and screen off: pass (delivered in about 10 s on `handshake-alarm`, shown on the lock screen, tap cold-started the app into the alarm sheet).
6. Fake USDT: pass (blocked, real address named).
7. Release: pass with the practice bot. Two-phone camera scan not rerun.
8. Widget, both sizes: pass ("Locked · watching", rate, 7-day range, credit). Alarm state not seen (test alarms do not change it, by design).
9. No network: pass (friendly "Couldn't connect" with Retry, no crash).
10. Secrets: none in the repo or the unpacked APK; only the Firebase Android key from `google-services.json`, which ships by design.
Phase 3: plain-language screens, coin select (USDT, SOL, SKR, paste; USDC appears only when the wallet holds it), SOL and SKR quotes, invite QR and **Share invite link**: pass. Seller **Take back** after expiry: pass.

**Fixed during the run:** after a lock was confirmed, the New trade screen could spin forever: a status request with no answer stalled the confirmation loop (wallet log showed the hand-back at once). Each status request now gives up after 8 s (bcf406e); the rebuilt APK locked and moved on in 12 s.

**Blink:** Cancel tested against the live API with script-signed transactions (buyer succeeded, coins back to the seller; other wallet and finished trade refused). dial.to is currently paused by its owner, so the Blink was not reopened there. Added the Solana Actions `X-Action-Version` / `X-Blockchain-Ids` headers and the matching CORS headers, and restyled the link preview image and page like the widget (2c9cabb). **Both need a backend deploy**, which the session could not run.

**README:** new top (pitch, links, four v1.1.0 screenshots), "Why it only makes sense on a phone", "Seeker features", "Trade links and Blinks", short limitations with the full list moved to `docs/limitations.md`, dApp Store status. No "Tested with real traders" section: `docs/user-proof.md` has no quotes yet.

**Open:** sign the APK and create release v1.1.0; the GitHub repository is private, so the README, release and APK links do not work for judges until it is made public; demo video link (`VIDEO_LINK_TODO`); deploy the backend; WhatsApp and dial.to screenshots; register the domain with Dialect for X; update `dapp-store/listing.json` digests after signing.

## Dev commands
```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export PATH=$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH
emulator -avd handshake                       # start the emulator
npx solana-mobile@latest device install fakewallet   # once per fresh emulator
cd app/android && CMAKE_BUILD_PARALLEL_LEVEL=3 ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --max-workers=3
adb install -r app/build/outputs/apk/debug/app-debug.apk
cd app && npx expo start --dev-client && adb reverse tcp:8081 tcp:8081
cd app && npm test                            # app unit tests
cd app && npx expo prebuild -p android        # after changing app.json plugins, icons or sounds
cd app/android && NODE_ENV=production CMAKE_BUILD_PARALLEL_LEVEL=3 ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64 --max-workers=3
# Let the emulator camera "see" a QR: put a screenshot of it on the virtual wall, open a scanner,
# then walk the camera there (once). If it reads the previous picture, scan again.
adb emu virtualscene-image wall /absolute/path/to/qr.png
adb emu automation play $ANDROID_HOME/emulator/resources/macros/Walk_to_image_room
```
The first native build is slow and memory hungry (this Mac has 16 GB). Close other apps first; later builds take under a minute.

## Next
1. Set up Firebase, Expo and Cloudflare ([steps](docs/background-alarms.md)) and run the locked-device test.
2. Run the Lagos trades, apply the resulting fixes, record the demo on two phones.
3. Register as a dApp Store publisher and take the widget screenshot ([packet](dapp-store/README.md)).

## Decisions
- Template `expo-web3js-minimal` over `expo-web3js-wallet`: smaller, already has MWA connect and sign, and has no `react-native-webview` dependency.
- Solana Mobile agent skills were installed by the template into `app/.agents/skills`.

## Known issues
- Faucet limits live in memory, so they reset on restart and are per instance on serverless hosting. Keep the faucet wallet's balance small, or add a shared store before judging.
- A trust card costs up to about 32 CoinGecko calls. There is only the 30 s cache and no rate limit on `/api/wallet`.
- CoinGecko reports authorities as present or revoked, so a handover from one key to another raises no alarm.
- The memo lookup reads at most 1000 signatures for a trade address.
- The template's wallet tools (Sign In, Send Transaction and so on) are still on Home, folded under "Wallet tools".
- A token with only some checks missing still gets a score; `missing` lists what was not checked, and the app shows "Not fully checked" when nothing was deducted.
- The looping alarm inside the app plays on the media volume; the notification uses the alarm volume. With media muted, the sheet only vibrates.
- Nothing has run on a physical phone. Two-phone release was not rerun on the release APK, and the camera scan was last tested in Phase 6.
- A local `assembleRelease` is signed with the Android debug key; run `scripts/sign-apk.sh` on it before publishing.
- A transaction expires if the wallet stays open for about a minute; the app explains it and the user retries.
- The credit reads "Data provided by CoinGecko", the first wording in CoinGecko's attribution guide (changed from "Data from" after v1.0.1; ships with the next APK). For on-chain data the guide also names GeckoTerminal.
- The "Unlisted token" demo chip is Wrapped NEAR (replaced a pump.fun token named "Jesus" on 6 Dec 2026). Live pools and listings change, so re-check it on the day. SKR is the verified long-tail example.
- Emulator only: if Gboard opens its stylus tutorial, run `adb shell settings put secure stylus_handwriting_enabled 0`.
