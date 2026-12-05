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
1. Prompt 1: backend (Hono) with `/api/verify`, `/api/quote`, `/api/risk`. Needs the CoinGecko docs MCP (not set up yet, see below) to confirm endpoint paths first.
2. Install Solana CLI and Anchor before Prompt 2.

## Still to set up
| Tool | Needed for | Install |
| --- | --- | --- |
| Solana CLI | escrow program (Phase 2) | `sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"` |
| Anchor (via avm) | escrow program (Phase 2) | `rustup update stable`, then `cargo +stable install --git https://github.com/solana-foundation/anchor avm --force && avm install latest && avm use latest` |
| CoinGecko docs MCP | verifying endpoints | `claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp` |
| CoinGecko MCP and skills | optional | `claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp`, `npx skills add coingecko/skills -g -y` |

## Decisions
- Template `expo-web3js-minimal` over `expo-web3js-wallet`: smaller, already has MWA connect and sign, and has no `react-native-webview` dependency.
- Solana Mobile agent skills were installed by the template into `app/.agents/skills`.

## Known issues
- `AppConfig.uri` is still the template's `https://example.com` (used by the Sign In button).
