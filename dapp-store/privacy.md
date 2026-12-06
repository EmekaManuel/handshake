# Handshake privacy notice

Handshake uses public Solana wallet addresses and transaction data to display and operate devnet escrows. The wallet approves and signs each wallet action. Handshake can read the selected public address and the result of the action. Wallet private keys remain in the wallet.

The Handshake backend uses CoinGecko to check token identities, quote prices, monitor market conditions and look up public trading history for wallets in a trade. Those requests can include public token addresses or wallet addresses. CoinGecko credentials are held on the server.

When background alarms are enabled, the device obtains a push token from Expo. Handshake stores that token alongside its trade registration in Cloudflare D1. Expo and Firebase Cloud Messaging use it to deliver alerts. Registrations are removed when a trade closes or expires, and invalid tokens are removed when Expo reports them. Delivery receipts are retained for up to 24 hours.

The app keeps trade terms, watch history and wallet connection preferences locally. Solana transaction records are public. Handshake does not sell user data.

For help or privacy questions, use the public issue tracker and omit private wallet credentials from your post. [Handshake support](https://github.com/EmekaManuel/handshake/issues)
