# Phase 2 checks and handoff

The signed v1.0.1 APK matches the SHA-256 and signing certificate recorded for the published release. Android SDK tools verified its package, version and signature. The Phase 2 source changes passed 110 backend tests, 29 app tests, type checks and app lint. [Published APK](https://github.com/EmekaManuel/handshake/releases/tag/v1.0.1)

## Clean-device checklist

Run on 6 Dec 2026 on a wiped emulator with the v1.0.2 release build (before signing). Results are in [PROGRESS.md](../PROGRESS.md#v102-widget-seeker-badge-phase-2-clean-device-run-6-dec-2026). Items marked pending need your accounts or physical phones.

1. **Install, connect and sign.** Connect and wallet signing previously passed on the emulator. A clean install of the signed Phase 2 APK is pending.
2. **Faucet for two wallets.** A prior run verified a payout to a test wallet. Recheck with two distinct wallets.
3. **Practice, trust card and watchdog.** Practice and the trust card previously passed. The new watcher registration and scheduled verdict path passed local integration tests. Recheck together on a device.
4. **Replay and response actions.** The foreground LIBRA replay and the live trade's re-quote and cancel paths passed in prior runs. On the Phase 2 device, show the replay alarm and use the re-quote and walk-away actions on a locked devnet trade.
5. **Locked-phone alarm.** Pending Firebase, Expo and Cloudflare setup. Local tests verified the 10-second replay delay, registered recipients, alarm payload and cold-start parsing. [Background alarm setup](background-alarms.md)
6. **Fake USDT.** The release previously showed Imposter and disabled Lock. Recheck the build that adds SKR.
7. **Camera release.** The signed QR and settlement passed earlier emulator checks. Rehearse the scan and release on two physical devices.
8. **Widget.** The API passed its cache, market range and live trade-status tests. The widget library must be installed and verified against Expo SDK 58 before building or testing either launcher size. [Widget SDK setup](https://saleksovski.github.io/react-native-android-widget/docs/tutorial/register-widget-expo)
9. **Offline.** Earlier release tests covered readable errors on Home, Practice and New trade. Repeat on the new APK.
10. **Secrets and attribution.** Scanned 347 project paths and all 1,475 unpacked v1.0.1 APK entries for configured secret values. The scan found none. Source review found attribution components on token checks, rates, wallet trust, watchdog, replay and alarm views. Check their visibility on the device.

## Remaining setup

- **Locked-phone alarm (item 5).** Needs Firebase, Expo and Cloudflare. [Background alarm setup](background-alarms.md)
- **Widget.** Both sizes and the "Locked, watching" state passed on one emulator launcher. Add a preview image and take the screenshot for the dApp Store listing. Check the alarm state on a device.
- **Seeker badge.** Verified through the live API for one holder and one non-holder. Not seen on a Seeker phone.
- **Trader feedback.** Run the 3–5 Lagos trades and add the observed issues and approved quotes to [user-proof.md](user-proof.md). The feedback fix pass depends on those notes.
- **Store and demo.** Publisher contact and portal registration are open. Record the demo on the signed v1.0.2 APK after the locked-device test. [Listing packet](../dapp-store/README.md)
