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
| Unlisted long-tail (pump.fun token, pool about 1 day old, about $46k liquidity) | `4nudep46jxo3zfFX17dtVGDSrw2PGGHuVioxXLbypump` | UNLISTED, risk 70 Low |
| Listed long-tail | BONK `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | VERIFIED |

These are live tokens and will drift. Re-check them before recording the demo.

### Done
- `backend/`: Hono + TypeScript. CoinGecko client with 30 s cache (failures never cached), `GET /api/verify`, `/api/quote`, `/api/risk`, JSON errors only.
- 43 unit tests pass (`npm test` in `backend/`): VERIFIED, IMPOSTER, UNLISTED, each risk deduction and its boundary, stablecoin rule, baseline, quote maths, parsers on real recorded responses.
- Ran locally against live CoinGecko: results in the demo table above.
- App: New trade screen (token, amount, real-coin badge, naira band with 7-day range, risk card, "Data from CoinGecko").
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

**Not verified:** reading a real QR code with the camera (the emulator camera shows a virtual room). Pasting the address is what was tested.

### Built
- `POST /api/faucet {address}`: 0.05 devnet SOL + 100 hUSDT. Once per address per day, plus 30 claims per hour overall. A failed send does not use up the claim. It refuses to run against mainnet.
- App: Home (balances, "Get test funds", my address QR, my open trades), New trade (buyer by paste or QR, expiry 5 min to 24 h, Lock), Trade room (status, countdown, amount, counterparty, agreed rate, real-coin badge, invite QR and share, buyer Cancel, seller Reclaim).
- Account switcher, shown when the wallet authorizes more than one account, so one phone can play both sides.
- On lock the seller's phone saves the `/api/risk` baseline in AsyncStorage under the trade PDA.

### Decisions
- Anchor client: `@anchor-lang/core` 1.2.2, the current name of `@coral-xyz/anchor`. Codama was not needed. It took two fixes: a `Buffer.subarray` patch for Hermes (`app/polyfill.js`) and a Metro stub for the `fs` import in that package (`app/metro.config.js`).
- The program stores no reference token or rate, so both go in an SPL Memo in the lock transaction: `handshake:v1;ref=<mint>;ngn=<rate>`. Both phones read it from the trade's first transaction. The program is unchanged. The memo is the seller's statement: nothing on chain checks the rate against CoinGecko.
- The agreed rate is the one on screen when Lock is pressed; the quote refreshes every 30 s.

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
```
The first native build is slow and memory hungry (this Mac has 16 GB). Close other apps first; later builds take under a minute.

## Next
1. Phase 4: `POST /api/watch`, the live watchdog panel, alarm history, `GET /api/wallet` and the trust card (New trade and Trade room).
2. You: deploy the backend to Vercel (`backend/README.md`) and give me the URL. Also set `BOT_SECRET_KEY`, `FAUCET_SECRET_KEY`, `SOLANA_RPC_URL`, `PROGRAM_ID` and `TEST_MINT` there before the faucet is used.

## Decisions
- Template `expo-web3js-minimal` over `expo-web3js-wallet`: smaller, already has MWA connect and sign, and has no `react-native-webview` dependency.
- Solana Mobile agent skills were installed by the template into `app/.agents/skills`.

## Known issues
- `AppConfig.uri` is still the template's `https://example.com` (used by the Sign In button).
- The backend is not deployed. The app talks to a local server through `adb reverse tcp:8787 tcp:8787`.
- Faucet limits live in memory, so they reset on restart and are per instance on serverless hosting. Keep the faucet wallet's balance small, or add a shared store before judging.
- Phase 4 must decide how the buyer gets a baseline: only the seller's phone saves one at lock.
- The memo lookup reads at most 1000 signatures for a trade address.
- The template's wallet tools (Sign In, Send Transaction and so on) are still at the bottom of Home.
- No release APK yet, and nothing has run on a physical phone.
- Emulator only: if Gboard opens its stylus tutorial, run `adb shell settings put secure stylus_handwriting_enabled 0`.
