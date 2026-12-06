# Demo video script (target 2:55, limit 3:00)

Two Android devices, **Seller** and **Buyer**. Keep "Devnet" and "Data provided by CoinGecko" visible in shots.

## Before recording

- Install the release APK and a Mobile Wallet Adapter wallet on both devices. At least the seller's device needs a working camera.
- Connect both, allow notifications, and tap **Get test funds** on both (the buyer needs devnet SOL to sign the re-quote).
- Buyer: tap **Receive** on the home screen.
- Check the media volume is up on both: the in-app alarm plays on it.
- Rehearse the camera scan on the real devices. It has not yet been tested between two physical phones.
- Re-check the demo tokens on the day. Live prices, pools and scores change.
- Cut the waiting for wallet approvals and devnet confirmations in the edit. Do not leave a wallet open for more than a minute: the transaction expires.

## Script

| Time | On screen | Voice-over |
| --- | --- | --- |
| 0:00–0:18 | A chat on a phone: "I get 25 USDT, meet me at the mall?" Use a mock chat with no real names or numbers. | "People sell crypto for cash face to face, often arranged on WhatsApp. Is that coin real? Is the rate fair? Will the tokens still be there, and worth the same, when you arrive?" |
| 0:18–0:30 | Handshake home on the seller's phone. **New trade** → **Paste a mint** → `So11111111111111111111111111111111111111112`. Amount `2`. | "Handshake. The seller picks what they're trading: here, SOL. On devnet the escrow holds a test token, and CoinGecko prices and watches the real one." |
| 0:30–0:50 | Verified badge → naira rate and 7-day range → risk card with its reasons. | "CoinGecko confirms this is the real contract, gives the naira rate and where today sits in the week, and scores the risk, with every deduction in plain English." |
| 0:50–1:05 | **Scan the buyer's code** → buyer's trust card → expiry **1 hour** → **Lock** → approve in the wallet. | "Before locking, the seller sees who they're dealing with. A wallet with no history says so. Then one signature locks the tokens in a Solana program." |
| 1:05–1:20 | Trade room on both phones: naira amount, countdown, watchdog panel. | "Both sides travel with the same view: the agreed amount, the countdown, and a watchdog checking CoinGecko every thirty seconds." |
| 1:20–1:42 | Both phones: home → **Replay a real rug** → **Play replay**. The alarms ring. Keep the "Replay of a real rug" title in shot. | "What does an alarm look like? This is a replay of a real rug, LIBRA, in February 2025, through the same rules. The price collapses, liquidity drains, and both phones ring." |
| 1:42–2:02 | Back to the live trade. Seller: **Re-quote at ₦…** → approve. Buyer: **Accept new price** → approve. The amount updates on both. | "When the market moves, they don't argue. The seller offers today's rate, the buyer accepts, and both signatures are on chain." |
| 2:02–2:28 | Buyer: **Show release QR** → approve. Seller: **Scan to release**. Checks turn green, **Release** → approve. Both show Released. | "At the meet-up the buyer signs a code that lasts two minutes. The seller's phone checks it against the chain. Count the cash, release, done." |
| 2:28–2:40 | **New trade** → **Paste a mint** → **Fake USDT**. "Not the real USDT", Lock disabled. | "And the classic trick: a token calling itself USDT. CoinGecko names the real contract, and Lock stays off." |
| 2:40–2:50 | **Practice trade** → **Start practice trade**: the bot's locked tokens appear. | "No second person? Practice mode runs a whole trade against a bot." |
| 2:50–2:55 | Title card: Handshake · repository link · "Data provided by CoinGecko" · Built on Solana · Solana Mobile. Replay sources: CoinGecko, GeckoTerminal. | "Handshake. CoinGecko watches the deal, Solana holds it." |

## If something goes differently

- **A real alarm fires on the SOL trade.** Use it: it is the product working. Re-quote straight from the alarm.
- **The wallet reports an expired transaction.** Tap again and approve promptly.
- **Rehearsing alarms on a live trade.** Holding the "Watchdog" title opens a developer switch. Its alarms are labelled "Test alarm"; do not present them as real.

## Phase 2 shots

**Widget (tested on the emulator).** In the 2:40–2:50 slot, show the home-screen widget: the USDT rate, then "Locked, watching" while a trade is open. Keep "Data provided by CoinGecko" in shot. Tapping it opens Handshake.

**Locked-phone notification (not tested yet).** It needs the Firebase, Expo and Cloudflare setup in [background-alarms.md](background-alarms.md). Once a locked-phone alarm has actually rung on a device, use the 1:20–1:42 slot: queue **Fire test alarm in 10 seconds**, lock the phone, cut the wait, show it ring and tap into the trade room. Keep the **Replay test** label visible. Until then, do not show or claim it.
