# Progress

## Phase 0: skeleton with wallet connect and sign (Sat 5 Dec) - NOT YET DONE

Done when: a signed message shows in the app on the emulator.

### Done
- App scaffolded into `app/` with `npx solana-mobile@latest create`, template `expo-web3js-minimal` (Expo 58, React Native 0.88, web3.js v1, `@wallet-ui/react-native-web3js`).
- App renamed to Handshake (package `com.handshake.p2p`, scheme `handshake`), devnet only.
- "Sign test message" button signs through Mobile Wallet Adapter, verifies the signature with tweetnacl and shows it in base58.
- Repo layout, root `.gitignore`, `backend/.env.example`, `app/.env.example`.

### Checked
- `tsc --noEmit` passes.
- `expo lint` passes.
- `expo export -p android` bundles the JavaScript.
- `expo prebuild -p android` generates the native project.

### Not checked
- No APK has been built. Nothing has run on an emulator or device.
- Connect and sign with Fake Wallet are untested.

## Next
1. Install the Android toolchain (below).
2. Create an emulator, install Fake Wallet, build the dev APK, connect and sign.
3. Then Prompt 1 (backend: verify, quote, risk).

## Blockers

Missing on this machine (checked 5 Dec):

| Tool | Needed for | Install |
| --- | --- | --- |
| JDK 17 (only JDK 25 present) | APK build | `brew install --cask zulu@17` |
| Android SDK, adb, emulator | APK build and run | `brew install --cask android-commandlinetools`, then `sdkmanager` (compileSdk 37, targetSdk 36, build tools 37.0.0, NDK 27.1.12297006) |
| Solana CLI | escrow program (Phase 2) | `sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"` |
| Anchor (via avm) | escrow program (Phase 2) | `cargo +stable install --git https://github.com/solana-foundation/anchor avm --force && avm install latest && avm use latest` (run `rustup update stable` first) |

Also not set up yet:
- CoinGecko MCP servers: `claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp` and `claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp`. Needed to verify endpoints before backend code.
- CoinGecko agent skills: `npx skills add coingecko/skills -g -y`.
- CoinGecko Analyst key: the claim form closes 12 Dec, 23:59 UTC.

## Decisions
- Template `expo-web3js-minimal` over `expo-web3js-wallet`: smaller, already has MWA connect and sign, and has no `react-native-webview` dependency.
- Solana Mobile agent skills were installed by the template into `app/.agents/skills`.

## Known issues
- `AppConfig.uri` is still the template's `https://example.com` (used by the Sign In button).
