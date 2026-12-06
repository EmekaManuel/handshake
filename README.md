# Handshake

Handshake is an Android app for face-to-face crypto trades: the seller's tokens are locked in a Solana escrow before the meet-up, and released when the seller scans a code the buyer has signed. CoinGecko data checks that the coin is real, prices it in naira, shows who the other wallet is, and keeps watching the token while both people travel.

Built for the Long Tail hackathon (CoinGecko API x Superteam), Solana Mobile track. It runs on **Solana devnet** with a test token.

| Fake USDT blocked | Naira rate and 7-day range | Watching the deal | Alarm on a replayed rug |
| --- | --- | --- | --- |
| <img src="docs/phase8-fake-usdt-blocked.png" width="200" alt="New trade screen showing a look-alike USDT marked as not the real coin, with the Lock button disabled"> | <img src="docs/phase9-naira-band.png" width="200" alt="New trade screen showing verified USDT, the naira rate and its 7-day range"> | <img src="docs/phase8-watchdog-usdt.png" width="200" alt="Trade room with the agreed naira amount, countdown and watchdog panel"> | <img src="docs/phase8-replay-alarm.png" width="200" alt="Full-screen alarm saying the price moved, during a replay of the LIBRA collapse"> |

## The problem

People sell crypto for cash face to face, often arranged over a chat app. Between agreeing a price and meeting, a lot can go wrong:

- the token can be a copy that only borrows a real coin's name;
- the buyer cannot be sure the seller still has the tokens, or will not move them;
- the price, the naira rate or the token's liquidity can change while both are travelling;
- neither side knows anything about the other wallet.

Handshake puts the tokens in escrow first, then uses CoinGecko data to check and watch the deal.

## Judge quick start

You need an Android phone or emulator and a wallet that supports Mobile Wallet Adapter. We tested with the Solana Mobile **Fake Wallet** on an Android emulator. Other wallets and physical phones have not been tested.

1. Install Fake Wallet. With an emulator running: `npx solana-mobile@latest device install fakewallet`
2. Download the APK from the [latest release](../../releases/latest) and install it: `adb install handshake-v1.0.2.apk` (or open the file on the phone and allow the install).
3. Open Handshake, allow notifications when asked, tap **Connect wallet** and authorize in the wallet.
4. Tap **Get practice money**. The faucet sends 0.05 devnet SOL and 100 hUSDT (the devnet test token; tap the small info icon next to it in the app for a short explanation), once per wallet per day.
5. Tap **Practice trade**, then **Start practice trade**. A bot locks 25 hUSDT for you.
6. Scroll down and tap **Play replay**. A recording of a real rug plays and the alarm fires. Tap **Back to replay**.
7. Tap **Sign and release with bot** and approve in the wallet. The tokens arrive in your wallet.

The v1.0.2 release predates the plain-language screens, the coin select, paying with SOL or SKR and the trade link preview described below. They are in the source and in current builds (see Setup), not in that APK.

Then try the checks: **New trade** (before connecting, **Check a token first**) → **Paste a mint** → **Fake USDT**. The app says it is not the real USDT, names the real mint, and keeps **Lock** disabled.

**A real trade between two wallets.** The seller opens **New trade** and pastes or scans the buyer's address (the buyer taps **Receive** on their home screen to show it), then locks. The buyer sees the trade on their home screen and taps **Show release QR**; the seller taps **Scan to release**. If your wallet authorizes several accounts (Fake Wallet: "Authorize x3"), you can switch accounts on one device, but scanning a release code needs a second screen.

## How a trade works

1. **Check.** The seller picks the coin from a select: USDT, SOL, SKR, anything else their wallet holds, or any coin by address. Handshake runs the real-coin check, shows the naira rate and its 7-day range, a risk score and the buyer's trust card.
2. **Lock.** The seller signs one transaction that moves the tokens into escrow and records the reference token and agreed rate as a memo.
3. **Watch.** While the trade room is open, the watchdog compares the token with its state at the start every 30 seconds. An alarm rings, vibrates and offers a re-quote (both sides sign the new rate) or a way out.
4. **Release.** The buyer signs a short-lived code. The seller's phone checks it against devnet, the seller counts the cash and releases.

If it goes wrong: the buyer can cancel at any time before release, and the seller can take the tokens back after the expiry the seller chose (5 minutes to 24 hours).

## How the CoinGecko API is used

All calls go through [`backend/`](backend/), which holds the API key and caches responses for 30 seconds. The app never calls CoinGecko directly. Paths below are relative to `https://pro-api.coingecko.com/api/v3`.

| Step of a trade | CoinGecko endpoints | What breaks without it |
| --- | --- | --- |
| **Real-coin check** (before every lock, USDT and USDC included) | `/onchain/networks/solana/tokens/{mint}/info`, `/coins/{id}`, `/search?query={symbol}` | A look-alike "USDT" is indistinguishable from the real one. Lock stays disabled until the check answers. |
| **Naira rate band and 7-day range** | `/onchain/simple/networks/solana/token_price/{mint}`, `/simple/price?ids=tether&vs_currencies=usd,ngn`, `/coins/{tether, solana or seeker}/market_chart?vs_currency=ngn&days=7` (the range is shown for those coins; other coins show today's rate only) | There is no rate to agree on and no way to tell whether today's naira rate is unusual. Lock stays disabled. |
| **Risk score and starting snapshot** | `/onchain/networks/solana/tokens/{mint}/info`, `.../tokens/{mint}/top_holders`, `.../tokens/{mint}/pools`, token price | No warning about mint or freeze authority, concentrated holders or thin liquidity, and nothing for the watchdog to compare against. Lock stays disabled. |
| **Coin select and "can you sell it?"** | `/onchain/wallets/{address}/balances` (what the seller holds, priced in naira), `.../tokens/{mint}/pools` (the biggest pool, to compare the trade with) | The select cannot show what you hold, and nothing warns when a trade is too big for the market to absorb: over 2% of the biggest pool warns, over 10% blocks Lock. |
| **Trust card** (the other wallet) | `/onchain/wallets/{address}/pnl`, `/onchain/networks/solana/wallets/{address}/trades`, `/onchain/wallets/{address}/balances`, plus the risk endpoints for its largest holdings | The other side is an anonymous string: no age, trade count, realised PnL or share of high-risk tokens. |
| **Watchdog alarms** | token price, `/simple/price`, `.../tokens/{mint}/info`, `.../top_holders?holders=40`, `.../tokens/{mint}/pools`, `/onchain/networks/solana/pools/{pool}` | A price crash, pulled liquidity, a whale selling or a changed authority goes unnoticed until the tokens are already worth less. |
| **Re-quote after an alarm** | the naira rate endpoints above | Neither side has a current reference for a new price. |
| **Practice trade** | real-coin check and naira rate for USDT | The bot cannot set an agreed rate. |
| **Replay of a real rug** (recorded once) | `/onchain/networks/solana/pools/{pool}/ohlcv/minute`, `.../pools/{pool}/trades/range`, `/coins/tether/history` | No real collapse to demonstrate the alarm on. |

Remove CoinGecko and what is left is a bare escrow: the app will not let you lock.

**Real-coin check.** `VERIFIED` when CoinGecko lists this exact mint as the coin's Solana contract. `IMPOSTER` when a well-ranked coin with the same symbol or name has a different contract: Lock is blocked and the real mint is named. Otherwise `UNLISTED`, which needs an "I understand" tick.

**Risk score.** Starts at 100 (higher is safer): mint authority −25, freeze authority −20, top-10 holders over 50% −20, top pool liquidity under $50k −20, top pool younger than 7 days −10, over 70% sells in the last hour −10. 70 and up is Low risk, 40–69 Medium, under 40 High. The official USDT and USDC mints, and wrapped SOL, are scored on liquidity only: SOL has no creator, and its biggest "holders" are exchange and pool accounts, so concentration and pool age say nothing about it.

**Watchdog rules.** Price 3% or more away from the agreed naira rate; top pool liquidity down 30% or more; a top-10 holder's balance down 10% or more (liquidity pool accounts excluded); mint or freeze authority switched on or revoked. Official USDT and USDC are watched on naira price only; wrapped SOL is not judged on its big holders, for the same reason as above.

Every screen that shows this data says "Data provided by CoinGecko" and links to [CoinGecko](https://www.coingecko.com/?utm_source=handshake&utm_medium=referral).

## How Solana Mobile is used

A native Expo / React Native app scaffolded from the official Solana Mobile template (`expo-web3js-minimal`), using Mobile Wallet Adapter through `@wallet-ui/react-native-web3js`.

| Action | Mobile Wallet Adapter call |
| --- | --- |
| Connect | authorize (devnet) |
| Lock, release, cancel, reclaim, re-quote | sign and send a transaction (simulated first, so failures are explained before the wallet opens) |
| Buyer's release code | sign messages: three codes in one approval, a new one shown every 90 seconds, each accepted for 120 seconds |
| Practice release | sign a message, sent to the bot, which runs the same checks as the seller's phone |
| Wallet tools (from the template) | sign in, sign a message, send a transaction |

Phone features: camera scanning of wallet addresses and release codes, a high-importance Android notification channel with its own sound and vibration, a looping full-screen alarm, and trade links. Each trade has one link (`<API>/api/actions/trade/<trade address>`): in a chat app it shows a preview card (amount, naira value, status), and its page opens the app through `handshake://trade/<address>`. A Solana Actions client (Blink) sees the same link as a card with **Open in Handshake** and **Cancel trade**. Cancel is the only on-chain button, and the server builds it only for the trade's buyer; release stays in the app because it needs the in-person code.

**Release code.** The buyer signs `handshake:v1:<trade address>:<unix time>`. Before the Release button unlocks, the seller's phone checks the shape of the code, that it is for this trade, that the tokens are still in escrow, that it names the trade's buyer, that the signature is the buyer's, and that it is no older than 120 seconds.

### The escrow program

| | |
| --- | --- |
| Program ID (devnet) | [`EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh`](https://explorer.solana.com/address/EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh?cluster=devnet) |
| Test token, hUSDT (devnet, 6 decimals) | [`HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX`](https://explorer.solana.com/address/HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX?cluster=devnet) |
| Framework | Anchor, using `token_interface` |

| Instruction | Signer | Rule |
| --- | --- | --- |
| `lock` | seller | amount above zero, expiry 5 minutes to 24 hours; creates the trade account and its vault |
| `release` | seller | pays the buyer, closes both accounts |
| `cancel` | buyer | any time before release; returns the tokens to the seller |
| `reclaim` | seller | only after expiry |

## Devnet token, mainnet data

No real money moves. The escrow on devnet always holds **hUSDT**, a test token made for this project. Each trade also records a **reference token**: a Solana **mainnet** mint (USDT by default, or any address you paste) that CoinGecko verifies, prices and watches. So "25 hUSDT" with USDT as reference is priced and watched as 25 real USDT. The trust card reads an address's mainnet history, since Solana addresses are the same on both networks.

## Setup

Tested on macOS with Node 24, JDK 17, the Android SDK, and Rust 1.89, the Solana CLI and Anchor 1.2.2 for the program.

### Backend

```bash
cd backend
cp .env.example .env     # add COINGECKO_API_KEY
npm install
npm test                 # no network needed
npm start                # http://localhost:8787
```

| Variable | Needed for |
| --- | --- |
| `COINGECKO_API_KEY` | everything. A CoinGecko Pro API key; the wallet PnL endpoint needs the Analyst plan or higher |
| `SOLANA_RPC_URL` | optional; the public devnet RPC is used when blank |
| `PROGRAM_ID`, `TEST_MINT` | faucet and practice trades |
| `FAUCET_SECRET_KEY`, `BOT_SECRET_KEY` | faucet and practice trades (base58 devnet secret keys) |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_D1_API_TOKEN`, `WATCH_CRON_SECRET` | optional; alarms while the phone is locked (a Cloudflare D1 database and a Worker that calls the API every minute). See [docs/background-alarms.md](docs/background-alarms.md) |
| `EXPO_PUSH_ACCESS_TOKEN` | optional; only if Expo enhanced push security is on |
| `MAINNET_RPC_URL` | optional; reads Seeker Genesis Tokens for the "Seeker verified" badge; the public mainnet endpoint is used when blank |

Without the faucet and bot keys the checks, watchdog and replay still run. Without the Cloudflare variables the API answers background-alarm requests with "not configured" and the app watches only while the trade room is open. The trade link and its preview card need no extra setup. Deployment to Vercel is described in [`backend/README.md`](backend/README.md).

### App

```bash
cd app
cp .env.example .env
npm install
npx expo prebuild -p android
export ANDROID_HOME=~/Library/Android/sdk     # or wherever your Android SDK is
cd android && NODE_ENV=production ./gradlew :app:assembleRelease
# APK: app/android/app/build/outputs/apk/release/app-release.apk
```

That APK is signed with the Android debug key. To sign it with your own key, run `bash scripts/sign-apk.sh` from the repository root.

To use the hosted backend and the deployed program, fill `app/.env` with:

```bash
EXPO_PUBLIC_API_URL=https://handshake-api-seven.vercel.app
EXPO_PUBLIC_PROGRAM_ID=EtzXrKhNYeXKkp31RBJZ91GzGzfGocDjo4p9UjUDx8Nh
EXPO_PUBLIC_TEST_MINT=HPuFNXzPQYiRZK7ty6oC8Q6XfcwXP7Za7CqyYSJwcADX
EXPO_PUBLIC_RPC_URL=
```

`EXPO_PUBLIC_EAS_PROJECT_ID` and `GOOGLE_SERVICES_FILE` are needed only for alarms while the phone is locked (the Firebase file comes from your own Firebase project). Only public values belong there. For development, build the debug APK (`./gradlew :app:assembleDebug`), install it with `adb install`, then run `npx expo start --dev-client` and `adb reverse tcp:8081 tcp:8081`. A debug build can use a local backend: set `EXPO_PUBLIC_API_URL=http://localhost:8787` and run `adb reverse tcp:8787 tcp:8787`.

On a 16 GB machine, building with `CMAKE_BUILD_PARALLEL_LEVEL=3 ./gradlew ... --max-workers=3` keeps memory in check; add `-PreactNativeArchitectures=arm64-v8a` for a quicker build that runs on an arm64 emulator or phone. The first native build is slow (12 minutes on ours). Gradle may warn that its daemon will stop after the build because of a Metaspace limit; that only makes the next build start slower.

### Escrow program (only to change or redeploy it)

```bash
cd program
npm install
solana-keygen new -o ~/.config/solana/handshake-deployer.json   # skip if you have it: never overwrite a key
anchor keys sync                                                # your own program ID
anchor test --validator legacy                                  # local validator, about 5 minutes
anchor build && anchor program deploy --provider.cluster devnet # the deployer needs devnet SOL
cd ../scripts && npm install && npm run mint-test-token && npm run fund
```

Funding the faucet and bot takes about 4.2 devnet SOL on top of the deployment. The scripts create the hUSDT mint, faucet and bot wallets, keep their keys outside the repository, write the secrets to `backend/.env` without printing them, and refuse to run against mainnet. Set `PROGRAM_ID` and `EXPO_PUBLIC_PROGRAM_ID` to your new program ID.

## Tests

| Where | Command | Covers |
| --- | --- | --- |
| `backend/` | `npm test` | verification, quotes, risk score, trust card, watchdog, replay, faucet, practice (128 tests, against recorded CoinGecko responses) |
| `app/` | `npm test` | release codes, re-quote agreement, error messages and API client (30 tests) |
| `program/` | `anchor test --validator legacy` | each instruction, wrong signers, early reclaim, double release (15 tests) |

## Known limitations

**The trade itself**
- Cash changes hands off chain. The program cannot force a seller to release after being paid: pay face to face and stay until your phone shows Released.
- The release code is checked by the seller's app (and by the practice bot), not by the program. On chain, release needs only the seller's signature.
- The program is upgradeable by its deployer, and has not been audited.
- Devnet only. A transaction expires if the wallet stays open for about a minute; the app says so and you retry.

**The watchdog**
- In the app it checks every 30 seconds while the trade room is open. Alarms while the phone is locked come from a separate background watcher (Cloudflare Worker, Cloudflare D1 and Expo push). The code and its local tests are in this repository. The Firebase, Expo and Cloudflare accounts are set up ([setup](docs/background-alarms.md)) and the scheduler runs every minute. On an emulator, a test alarm reached the phone while its screen was off and after the app process was killed, and tapping it opened the alarm sheet. It has not been tried on a physical phone, after a force-stop (Android blocks push until the app is opened again), or with a real market move, so treat the foreground watchdog as the dependable one.
- The buyer's phone compares against the token as that phone first saw it, which can be later than the lock.
- A handover of mint or freeze authority from one key to another raises no alarm, because CoinGecko reports only whether the authority exists.
- Holding the "Watchdog" title opens a developer switch that forces alarms. Each is labelled "Test alarm".

**The data**
- The naira rate is derived from CoinGecko's Tether prices. It is a reference, not a quote from a local cash market.
- "Top pool" is the pool CoinGecko lists first, so even a large token can be marked down for a thin or new pool.
- A low score is not a promise: a young, unlisted token can still score "Low" risk (70).
- When some checks return no data they are listed as not checked, and the score covers the rest.
- The trust card looks back about a year and rates at most six of the wallet's tokens. A new or unused wallet shows "New wallet".
- The rug replay is the February 2025 LIBRA collapse: ten 15-minute readings. It shows price and liquidity alarms; historical holder and authority data are not included. Liquidity is estimated from archived pool balances read from Solana ([method and sources](backend/README.md#libra-replay)).

**Hosting and testing**
- Faucet and practice rate limits are held in memory, so they are per server instance.
- Tested on an Android emulator with Fake Wallet only. Release by camera scan has not been tested between two physical phones.
- The home-screen widget was checked on one emulator launcher only: both sizes, light and dark, resizing, "No open trade" and "Locked, watching". Its orange Alarm state has not been seen, because only a real live alarm shows it (test and replay alarms do not change the widget). Nothing was checked on a physical phone.
- "Seeker verified" reads the Seeker Genesis Token on Solana mainnet with Solana Mobile's official package. It was checked against one known holder and one non-holder through the live API, not on a Seeker phone. It shows which kind of phone a wallet is, not that the person is trustworthy.
- SKR can be priced, checked and watched like any token, but the escrow still locks the devnet test token, so no real SKR changes hands.
- SOL trades lock devnet wrapped SOL. A lock was run on an emulator; release, cancel and reclaim of a SOL trade have not been run on a device yet. By design, on release or cancel the receiver gets wrapped SOL (Home shows a "Turn into SOL" card), and reclaim turns it back in the same transaction.
- The trade link preview was checked in a chat app and the Blink routes against the live API. The link opened as a Blink on dial.to. Signing **Cancel** from a wallet through a Blink client has not been tested. A Blink client may also need the domain registered with it before it shows the card.
- The coin select reads the seller's mainnet holdings, because a devnet wallet holds only practice coins. Coins CoinGecko cannot price are not listed; paste their address instead.

## dApp Store preparation

The local listing packet has verified v1.0.1 APK metadata, an icon, a banner, four app previews, listing copy and a privacy notice. Publisher registration, the widget screenshot and the Phase 2 device checks are pending. [Listing packet](dapp-store/README.md)

## Repository

```
app/       Expo app
program/   Anchor escrow program and tests
backend/   Hono API (the only holder of the CoinGecko key)
scripts/   Test token, faucet and bot funding, replay recorder
docs/      Screenshots and demo script
```

Data provided by [CoinGecko](https://www.coingecko.com/?utm_source=handshake&utm_medium=referral).
