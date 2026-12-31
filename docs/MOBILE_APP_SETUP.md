# Arbiter Coffee Shop — Mobile App Setup (\$0 Direct APK + Self-Hosted OTA)

Arbiter Coffee Shop uses **Capacitor 8** + **`@capgo/capacitor-updater`** (self-hosted manual mode) so the **Android**, **iOS**, and **Web PWA** apps share one React/Vite codebase (`frontend/src`) and update automatically from Hostinger on every push to `main`.

---

## \$0 Direct Signed Android APK Distribution (`arbitercoffeeshop.com/app`)

No Google Play \$25 fee required — customers install once from **`https://arbitercoffeeshop.com/app`** (or scan the counter QR code), and every future web/UI/menu update arrives automatically over-the-air via `/ota/latest.json`.

### Step 1 — Generate a Free Signing Keystore (One-Time)
Run this on your computer (Java JDK installed — keep the generated file private, **never commit it to git**):

```bash
keytool -genkey -v -keystore arbiter-release.keystore -alias arbiter -keyalg RSA -keysize 2048 -validity 10000
```

> Save the keystore file and both passwords somewhere safe (e.g., password manager). Android requires the **exact same keystore** for future APK updates (and Google Play upload if you publish later).

### Step 2 — Base64-Encode the Keystore (Windows PowerShell)
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("arbiter-release.keystore")) | Set-Clipboard
```

### Step 3 — Add 4 Repository Secrets on GitHub
Go to **GitHub → Settings → Secrets and variables → Actions → New repository secret**:
- `ANDROID_KEYSTORE_BASE64` — paste the Base64 string copied in Step 2
- `ANDROID_KEYSTORE_PASSWORD` — keystore password you chose
- `ANDROID_KEY_ALIAS` — `arbiter`
- `ANDROID_KEY_PASSWORD` — key password you chose

### Step 4 — Build & Publish Your APK in 1 Click
1. Open **GitHub → Actions → Mobile Build (Android & iOS) → Run workflow**.
2. Choose:
   - **`platform`:** `android`
   - **`android_build_type`:** `apk-release`
   - **`publish_to_website`:** `true` (checked)
3. When it finishes (~3 min), your signed APK is live at:
   - Download page + QR code: **`https://arbitercoffeeshop.com/app`**
   - Direct APK file: **`https://arbitercoffeeshop.com/downloads/arbiter-coffee.apk`**
   - Metadata JSON: **`https://arbitercoffeeshop.com/downloads/android-latest.json`**

*(If you want to test immediately before creating a keystore, run with `android_build_type: apk-debug` and download the APK artifact from GitHub Actions!)*

---

## How Self-Hosted OTA Live Updates Work (\$0/month)
1. Every push to `main` triggers `.github/workflows/deploy.yml`.
2. After `npm run build`, GitHub Actions runs `npm run ota:package` (`frontend/scripts/package-ota.mjs`) to generate:
   - `dist/ota/bundles/<version>.zip` (excludes `.htaccess`, `home.html`, `sw-v2.js`, `workbox-*.js`, `ota/**`, `downloads/**`)
   - `dist/ota/latest.json` (version, HTTPS zip URL, SHA-256 checksum, `minNativeVersion`, `mandatory`)
3. Bundles sync **without `--delete`** before `latest.json` updates, and `downloads/` is excluded from `--delete` so your live APK is never wiped by web deploys.
4. When the app opens or resumes (10-minute cooldown), `checkForOtaUpdate()` downloads the zip, verifies SHA-256, and displays **"App update ready — Restart now"**.
5. On startup, `initNativeShell()` calls `CapacitorUpdater.notifyAppReady()` so any broken bundle automatically rolls back after 10 seconds.

---

## Built-In Native APK Self-Updater (Approach B)
For rare native changes (new permissions, plugins, icons), the Android app checks **`https://arbitercoffeeshop.com/downloads/android-latest.json`** on launch and resume (10-minute cooldown):
1. Compares the installed `versionCode` (`buildNumber`) and `versionName` (`version`) — now injected dynamically by `mobile-build.yml` via `-PappVersionCode` / `-PappVersionName`.
2. When a newer release is found, shows **"New app update v1.0.x — Update now"** above OTA prompts.
3. `ApkUpdaterPlugin` downloads the APK from `https://arbitercoffeeshop.com/` with a live progress bar, verifies the **SHA-256 checksum** on-device, and launches Android's native **"Update Arbiter Coffee Shop?"** installer dialog (prompting once for *"Allow from this source"* if not already granted).
4. Older APKs that lack `ApkUpdaterPlugin` (e.g., `v1.0.2` receiving this code via OTA) gracefully open the direct download URL in the system browser.

---

## Native Android Push Notifications (Firebase Cloud Messaging — \$0/month)
The app uses **FCM HTTP v1** (free Spark plan, no billing required) with 3 Android Notification Channels:
- `orders_updates` (High) — Order confirmations, prep updates, and ready-for-pickup alerts.
- `staff_orders` (Max / Heads-up) — Incoming online/POS orders and customer inquiries for staff & admins.
- `promos_news` (Default) — Arbiter Pass milestones, loyalty rewards, announcements, and shift reminders.

### One-Time Firebase Setup (2 Free Files — Never Commit to Git)
1. Create a free project in [Firebase Console](https://console.firebase.google.com) and add an Android app with package name **`com.arbitercoffeeshop.app`**.
2. Download **`google-services.json`** and Base64-encode it (PowerShell):
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | Set-Clipboard
   ```
   Save it as GitHub Actions secret **`FIREBASE_GOOGLE_SERVICES_JSON_BASE64`** (decoded during `mobile-build.yml`, never committed).
3. In Firebase **Project Settings → Service accounts → Generate new private key**, download the service account JSON, Base64-encode it, and add to Hostinger **`backend/.env`**:
   ```env
   FCM_SERVICE_ACCOUNT_BASE64=<paste-base64-string>
   ```
   *(You can also use `FCM_SERVICE_ACCOUNT_PATH=/absolute/path/to/firebase-sa.json` or `FCM_SERVICE_ACCOUNT_JSON=...`.)*
4. Run **`php artisan config:clear`** on Hostinger (or push to `main`), then rebuild & publish the Android APK via **`Mobile Build (Android & iOS)`**.

---

## iOS (\$0 vs App Store)
- **\$0 Today:** iPhone/iPad users visit `https://arbitercoffeeshop.com/app` in Safari → **Share → Add to Home Screen** (full-screen app, push notifications, instant updates).
- **Future App Store (\$99/yr):** Open `frontend/ios/App` in Xcode (on macOS or cloud Mac runner) with an Apple Developer account. Physical food & beverage orders are exempt from Apple's 30% IAP fee (Guideline 3.1.1).

---

## Local Commands (inside `frontend/`)
```bash
npm run mobile:sync          # Build & sync both Android and iOS
npm run mobile:sync:android  # Build & sync Android only
npm run mobile:sync:ios      # Build & sync iOS only
npm run mobile:android       # Open in Android Studio
npm run mobile:ios           # Open in Xcode (macOS)
npm run ota:package          # Test packaging dist/ota/ locally
```
