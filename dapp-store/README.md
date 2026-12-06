# Handshake listing packet

The listing copy, image paths and signed v1.0.1 release details are in [listing.json](listing.json). The current publishing CLI reads flags for a release and matches the Android package to an existing app in the Publisher Portal. Use the JSON as a checklist for the portal fields. [Publishing CLI](https://docs.solanamobile.com/dapp-store/publishing-cli)

## Assets and local validation

- The icon is an opaque 512 × 512 copy of the app icon. The banner is 1200 × 600 and uses the existing Handshake mark.
- The four 1080 × 1920 previews frame real emulator captures of the welcome screen, trust card, replay alarm and practice release. The source captures are in `docs/`. A widget capture is pending a build that can be tested in the launcher. [Listing guidelines](https://docs.solanamobile.com/dapp-store/listing-page-guidelines)
- Android SDK `apksigner` and `aapt` verified the local APK's release certificate, package `com.handshake.p2p`, version 1.0.1 and version code 2. The APK and certificate SHA-256 digests match [listing.json](listing.json). The signed artifact is the existing release. [GitHub APK](https://github.com/EmekaManuel/handshake/releases/tag/v1.0.1)

## Publisher steps still open

1. Choose the support email for the portal and publish the [privacy notice](privacy.md) at a public URL.
2. Register the publisher account and review the portal's mainnet SOL fee for minting the app NFT. The publisher wallet and the existing Android signing key are needed for future releases. [Publishing portal](https://publish.solanamobile.com)
3. Finish the Phase 2 device tests and sign any new APK with the same Handshake release key using the repo's signing script. Check the certificate against v1.0.1 before posting the update. [Signing guide](https://docs.solanamobile.com/dapp-store/build-and-sign-an-apk)

The documented CLI starts publication. The checks above used the Android SDK and the published listing dimensions locally. The account setup, mint and submission remain publisher actions.
