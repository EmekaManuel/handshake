# Known limitations

The full list. The [README](../README.md#known-limitations) keeps a short version.

**The trade itself**
- Cash changes hands off chain. The program cannot force a seller to release after being paid: pay face to face and stay until your phone shows Released.
- The release code is checked by the seller's app (and by the practice bot), not by the program. On chain, release needs only the seller's signature.
- The program is upgradeable by its deployer, and has not been audited.
- Devnet only. A transaction expires if the wallet stays open for about a minute; the app says so and you retry.

**The watchdog**
- Alarms while the phone is locked come from a background watcher (Cloudflare Worker and D1, Expo push) that checks open trades every minute ([setup](background-alarms.md)). On an emulator with v1.1.0, a test alarm rang with the screen off and after the app process was killed, showed on the lock screen, and tapping it opened the alarm sheet with Re-quote and Walk away. Not yet tried on a physical phone or with a real market move; after a force-stop Android blocks push until the app is opened again. In the app, the watchdog also checks every 30 seconds while the trade room is open.
- The buyer's phone compares against the token as that phone first saw it, which can be later than the lock.
- A handover of mint or freeze authority from one key to another raises no alarm, because CoinGecko reports only whether the authority exists.
- Holding the "Watchdog" title opens a developer switch that forces alarms. Each is labelled "Test alarm".

**The data**
- The naira rate is derived from CoinGecko's Tether prices. It is a reference, not a quote from a local cash market.
- "Top pool" is the pool CoinGecko lists first, so even a large token can be marked down for a thin or new pool.
- A low score is not a promise: a young, unlisted token can still score "Low" risk (70).
- When some checks return no data they are listed as not checked, and the score covers the rest.
- The trust card looks back about a year and rates at most six of the wallet's tokens. A new or unused wallet shows "New wallet".
- The rug replay is the February 2025 LIBRA collapse: ten 15-minute readings. It shows price and liquidity alarms; historical holder and authority data are not included. Liquidity is estimated from archived pool balances read from Solana ([method and sources](../backend/README.md#libra-replay)).

**Hosting and testing**
- Faucet and practice rate limits are held in memory, so they are per server instance.
- Tested on an Android emulator with Fake Wallet only. Release by camera scan has not been tested between two physical phones.
- The home-screen widget was checked on one emulator launcher only: both sizes, light and dark, resizing, "No open trade" and "Locked, watching". Its orange Alarm state has not been seen, because only a real live alarm shows it (test and replay alarms do not change the widget). Nothing was checked on a physical phone.
- "Seeker verified" reads the Seeker Genesis Token on Solana mainnet with Solana Mobile's official package. It was checked against one known holder and one non-holder through the live API, not on a Seeker phone. It shows which kind of phone a wallet is, not that the person is trustworthy.
- SKR can be priced, checked and watched like any token, but the escrow still locks the devnet test token, so no real SKR changes hands.
- SOL trades lock devnet wrapped SOL. On an emulator a SOL lock and a reclaim ran (reclaim turns it back into SOL in the same transaction), and the "Turn into SOL" card unwrapped leftover wrapped SOL. Release and cancel of a SOL trade have not been run; by design the receiver then gets wrapped SOL and Home shows the "Turn into SOL" card.
- The trade link preview was checked in WhatsApp. The Blink's **Cancel** was tested against the live API by signing its transaction with a script: the buyer's cancel succeeded and returned the coins to the seller, and other wallets and finished trades were refused. It has not been signed inside a Blink client. The link opened as a Blink on dial.to earlier, but dial.to is currently unavailable. X shows Blink cards only for domains in Dialect's registry, and this one is not registered.
- The coin select reads the seller's mainnet holdings, because a devnet wallet holds only practice coins. Coins CoinGecko cannot price are not listed; paste their address instead.
