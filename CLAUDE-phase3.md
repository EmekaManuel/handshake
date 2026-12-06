# Handshake — Phase 3 specs

Read this together with CLAUDE.md and CLAUDE-phase2.md. Where they conflict, this file wins for Phase 3 work.

Phase 3 borrows from the Long Tail consumer track ("could someone new to crypto use it without help?") and applies it to our Solana Mobile entry.

## Plain language

- Test for every screen: a Lagos P2P trader who has never used a crypto wallet can understand it out loud, first time.
- Every warning = what happened + what to do next.
- Wallet and network errors become friendly messages with Retry; raw errors only behind a "Details" toggle.
- Banned in the UI: escrow, PDA, mint, authority, liquidity, devnet, lamports, signature, base58, RPC, slippage, on-chain, program.

**Glossary (use these words):**

| Instead of | Say |
| --- | --- |
| escrow / lock in escrow | locked safely until you meet |
| mint authority present | the creator can still print more of this coin |
| freeze authority present | the creator can freeze your coins |
| liquidity | how easy it is to sell |
| liquidity pulled | buyers have disappeared: it's suddenly hard to sell |
| top-10 holders own > 50% | a few wallets own most of this coin |
| whale selling | a big holder is selling |
| price moved ≥ 3% | the price changed since you agreed |
| imposter token | this isn't the real [USDT]. Don't accept it. Ask for the real one. |
| unlisted token | we can't find this coin's price. Only trade it if you know it well. |
| sign transaction | confirm in your wallet |
| release | send the coins to the buyer |
| reclaim (after expiry) | take your coins back |
| devnet / test tokens | practice money (not real) |
| trade PDA / address | trade code |

## First-run guide

Three steps, shown once after the welcome screen, skippable, reopenable from Settings → "How Handshake works":

1. Lock your crypto before you meet.
2. We watch the price while you travel.
3. Release only when you're paid.

The last step offers "Try a practice trade".

## Pay with any token

- Token picker lists the seller's holdings with naira values from Coingecko; USDT, USDC, SOL and SKR first; "Paste a token address" last.
- SOL is locked as wrapped SOL inside the same transaction and unwrapped for the receiver.
- Every token goes through the same real-coin check, risk card, naira rate band and watchdog. No parallel paths.
- "Can you sell it?" rule (non-stablecoins): trade size > 2% of the top pool's liquidity → warning; > 10% → Lock blocked. Shown as a line on the risk card.
- Devnet: trades lock the test mint or devnet wrapped SOL; data comes from the real mainnet token, labelled in one line.

## Trade Blink (optional)

- Solana Action at `/api/actions/trade/:pda`: read-only trade card; actions "Open in Handshake" and buyer-only "Cancel trade".
- The same URL serves Open Graph tags and a generated preview image, because WhatsApp shows link previews, not Blinks.
- Follow the current official Actions/Blinks docs; never guess the spec. Rate-limit; 404 for unknown trades; no secrets.

## Scope and cuts

- In scope: plain language (must do), pay with any token (merged with the SKR task), trade Blink (only if Phase 2 must-ships are done by 10 Dec).
- Cut order: Blink first, then narrow the token picker to USDT + SOL. Never cut the plain-language pass.
- Out of scope: weekly digest, tax reports, tokenized stocks.

## Demo additions

Show the first-run guide for three seconds, lock SOL with its naira value showing live, and (if built) paste the trade link into WhatsApp to show the buyer's preview.
