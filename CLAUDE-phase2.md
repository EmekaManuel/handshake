# Handshake — Phase 2 specs

Read this together with CLAUDE.md. Where they conflict, this file wins for Phase 2 work.

- **Background watching:** backend stores {trade, role, pushToken, baseline} per open trade; a 60 s scheduled job runs the same watchdog rules and sends Expo push (channel `handshake-alarm`, high priority) on a new alarm. Dedupe per trade + alarm type. Unregister on release, cancel, reclaim. Tapping a notification opens the Trade room and AlarmSheet from any app state. Replay mode must work so the alarm can be triggered on demand.
- **Widget:** `GET /api/widget` returns USDT/NGN rate, 7-day low/high, 24h change, updatedAt, optional trade status, and the CoinGecko attribution string. Small and medium Android widgets; status always word + icon; alarm orange with dark text; refresh every 30 min plus on trade events.
- **Genesis badge / SKR:** read the official Solana Mobile docs before building; never guess addresses or verification rules. Badge says "Seeker verified" and never implies trustworthiness. SKR goes through the same real-coin check, risk card, rate band and watchdog as any token.
- **dApp Store:** assets and config live in `/dapp-store`; the release keystore and any secrets stay out of the repo.
- **User proof:** `docs/user-proof.md` holds real quotes from real traders only. Never invent quotes.

## Scope and cuts

- Phase 2 is in scope: background push alarms (must ship), home-screen widget, Seeker Genesis badge, SKR as a lockable token, dApp Store readiness, clean-device checklist.
- Cut order if behind: SKR, then dApp Store prep, then the widget. Never cut background alarms or the clean-device test.
- Out of scope until after submission: NFC tap, actually submitting to the dApp Store (we only prepare it).

## Phase 2 demo

Lock the phone, let the background alarm ring, tap it, re-quote, scan and release; end on the home-screen widget and the dApp Store-ready listing.
