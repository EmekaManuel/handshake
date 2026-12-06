# Set up background alarms for Android

Handshake uses the existing Vercel API for watcher requests, Cloudflare D1 for durable registrations and alarm history, and a Cloudflare Worker to call the API once a minute. Expo delivers the Android notifications through Firebase Cloud Messaging.

## Firebase and Expo

1. Open the Firebase Console and create or select the Handshake project. Go to **Project settings → General → Your apps → Add app → Android**. Enter `com.handshake.p2p`, click **Register app**, and download `google-services.json`. Save it as `app/google-services.json`, which this repo ignores. [Firebase Android setup](https://firebase.google.com/docs/android/setup)
2. From `app/`, run `npx eas-cli@latest login` and `npx eas-cli@latest init` to create or link the Expo project. If the CLI asks you to add the ID to the dynamic app config, copy the UUID it gives you to `EXPO_PUBLIC_EAS_PROJECT_ID` in `app/.env`. Set `GOOGLE_SERVICES_FILE=./google-services.json` in the same file. Check that the Expo project uses the Android application identifier `com.handshake.p2p`. [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/)
3. In the Google Cloud Console for that Firebase project, open **IAM & Admin → Service Accounts**. Select the service account with the **Firebase Cloud Messaging API Admin** role, then **Keys → Add key → Create new key → JSON**. Save that private service-account JSON outside the repo. In Firebase **Project settings → Cloud Messaging**, check that **Firebase Cloud Messaging API (V1)** is enabled. [Expo FCM credentials](https://docs.expo.dev/push-notifications/fcm-credentials/)
4. In the Expo project dashboard, open **Credentials → Android → com.handshake.p2p**. Under **Service credentials → FCM V1 service account key**, click **Add a service account key → Upload new key**, select the service-account JSON from step 3, then click **Save**. The APK uses the Firebase Android configuration from step 1. [Expo credential upload](https://docs.expo.dev/push-notifications/fcm-credentials/#expodev)

## Cloudflare and Vercel

From `backend/`, create the database and apply the schema.

```sh
npx wrangler login
npx wrangler d1 create handshake-watch
npx wrangler d1 execute handshake-watch --remote --file=cloudflare/watch-schema.sql
```

Copy the account ID and database ID. In Cloudflare **My Profile → API Tokens → Create Token → Create Custom Token**, grant **Account → D1 → Edit** on the account that owns this database. Enter the account ID, database ID and API token in the linked Vercel project's **Settings → Environment Variables** as `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID` and `CLOUDFLARE_D1_API_TOKEN`. Save the API token as a production Secret. [D1 setup](https://developers.cloudflare.com/d1/get-started/) · [D1 query API](https://developers.cloudflare.com/api/typescript/resources/d1/subresources/database/methods/query/)

Generate a shared secret with `openssl rand -hex 32` and add it to Vercel as the production Secret `WATCH_CRON_SECRET`. If the Expo project has enhanced push security enabled, also add its access token as the production Secret `EXPO_PUSH_ACCESS_TOKEN`. Redeploy the Vercel backend, then deploy the scheduler from `backend/`.

```sh
vercel --prod
npx wrangler deploy --config cloudflare/wrangler.toml
npx wrangler secret put WATCH_CRON_SECRET --config cloudflare/wrangler.toml
```

Enter the same cron secret when Wrangler prompts. The Worker points to `https://handshake-api-seven.vercel.app`. If you use a different API domain, update `WATCH_API_URL` in the Wrangler config before deploying. Check **Workers & Pages → handshake-watch-scheduler → Settings → Triggers** for the every-minute Cron Trigger. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)

## Rebuild and test on a locked Android device

1. From `app/`, run `npx expo prebuild -p android` so the Android build includes the Firebase configuration. Build the release APK with the Gradle command in [PROGRESS.md](../PROGRESS.md#dev-commands), then use the existing signing script for a shareable APK.
2. On an Android phone or an emulator with Google Play services, install the native build and Fake Wallet. Open Handshake, allow notifications, connect the wallet, and start a practice trade or open a fresh locked trade. Approve the wallet message for background alarms. The trade room confirms when registration is ready.
3. Press and hold **Background alarms**, tap **Fire test alarm in 10 seconds**, then press Home and lock the screen. To also test process death, use `adb shell am kill com.handshake.p2p` after pressing Home. Android requires a relaunch after a force-stop before it resumes push delivery. [Expo notification delivery states](https://docs.expo.dev/push-notifications/what-you-need-to-know/)
4. The replay becomes eligible after 10 seconds and the Worker checks once a minute. The expected notification is **Replay · Liquidity pulled**. Tap it to open the trade room and the alarm sheet. Release or cancel the trade and confirm a later tick sends zero alerts for it.

Expo tickets show that Expo accepted a message. Receipts confirm whether it reached the next push service. The locked-device check is how we verify the alarm sounds and the tap opens the correct screen. [Expo tickets and receipts](https://docs.expo.dev/push-notifications/sending-notifications/)
