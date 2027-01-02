# ArbiterCoffeeHUB

Full-stack commerce, loyalty, VIP membership, POS, workforce, and administration platform for **Arbiter Coffee Shop** (Bagong Bayan 2, Bongabong, Oriental Mindoro).

A single React + TypeScript codebase (`frontend/`) powers the **Web PWA**, **Android APK**, and **iOS** app (via **Capacitor 8** with self-hosted OTA updates), backed by a **Laravel 12** REST API (`backend/`).

## Production Links

| Surface | URL |
| :--- | :--- |
| Public Storefront & PWA | `https://arbitercoffeeshop.com` |
| Backend REST API | `https://api.arbitercoffeeshop.com/api/v1` |
| Android APK Download & iOS Install Guide | `https://arbitercoffeeshop.com/app` |
| OTA Update Manifest | `https://arbitercoffeeshop.com/ota/latest.json` |
| Android Release Manifest | `https://arbitercoffeeshop.com/downloads/android-latest.json` |

---

## Tech Stack

### Backend (`backend/`)
- **PHP 8.2+ · Laravel 12** (68 database migrations · 60 PHPUnit test files)
- **Authentication & RBAC:** Laravel Sanctum, Spatie Laravel Permission, optional 2FA, Google OAuth (PKCE + native deep-link bridge)
- **Realtime & Push:** Pusher Channels (with Laravel Reverb support), Web Push (`minishlink/web-push` VAPID), and native mobile **Firebase Cloud Messaging (FCM HTTP v1)** via `App\Services\FcmService`
- **Tooling & Observability:** L5-Swagger OpenAPI docs, Sentry (`sentry/sentry-laravel`), Predis

### Frontend & PWA (`frontend/`)
- **React 19 · TypeScript 5.9 · Vite 7 · Tailwind CSS v4** (18 Vitest files, 86 unit tests)
- **State & Routing:** TanStack Query v5, React Router 7, React Hook Form + Zod v4, Axios
- **UI & Visualization:** Motion, Lucide React, Leaflet (delivery pin maps), Three.js + TopoJSON (Coffee Belt Explorer), `qrcode` & `jsqr`
- **Realtime & Offline:** `laravel-echo` + `pusher-js`, `vite-plugin-pwa` (Workbox `sw-v2.js`), offline POS queue

### Mobile (`frontend/android/`, `frontend/ios/`)
- **Capacitor 8** (`com.arbitercoffeeshop.app`) with 7 plugins:
  - `@capacitor/app`, `@capacitor/browser`, `@capacitor/network`, `@capacitor/push-notifications`, `@capacitor/splash-screen`, `@capacitor/status-bar`, `@capgo/capacitor-updater`
- **Self-Hosted OTA Live Updates:** Automatic background bundle checks against `/ota/latest.json` with SHA-256 verification and a 10-second rollback watchdog (`appReadyTimeout: 10000`)
- **In-App Android APK Updater:** Custom `ApkUpdaterPlugin.java` downloads verified APKs directly inside the app and launches Android's compact `PackageInstaller.Session` bottom-sheet modal (with automatic `FileProvider` fallback)
- **Native Google Sign-In:** Opens Chrome Custom Tabs / Safari via `@capacitor/browser` and returns via `com.arbitercoffeeshop.app://auth/google/callback`
- **Android Notification Channels:** `orders_updates` (High), `staff_orders` (Max / Heads-up), and `promos_news` (Default)

---

## Platform Capabilities

### Public Storefront (`/`)
- Storefront Home with live open status, service modes (Dine In, Take Out, Delivery), signature menu carousel, **Today's Origins**, Coffee Belt Explorer (2.5D animated SVG map + optional 3D WebGL globe toggle), Loyalty & Arbiter Pass overview, and latest news
- Menu (`/menu`, `/menu/:id`) with category filters, hybrid Best Seller badges (admin pin + automatic sales fallback), customizable drink sizes, add-ons, and Combo Set upgrades
- Origins (`/beans`), News & Updates (`/news` with pinned posts & `?post=<id>` deep-linking), Visit (`/visit`), Contact (`/contact`), Inquiries (`/inquiries`), and Legal pages (`/loyalty-terms`, `/privacy-policy`, `/terms-of-service`)
- **About (`/about`)** featuring awards, brand pillars, team showcase, and an **Interactive Option 1 Milestones Timeline** (horizontal chapter scrubber, spotlight card with swipe/arrow-key navigation, and `Interactive` / `View All` modes)

### Customer Account & Commerce (`/account/*`, `/orders/*`, `/checkout`)
- Cart drawer and checkout with GCash/Cash options and required Leaflet Google Maps delivery pin picker
- **Digital Loyalty Card (`/account/rewards`):** 10-stamp card (₱600+ per stamp; free starter at stamp 5, free coffee at stamp 10)
- **Arbiter Pass VIP (`/account/arbiter-pass`):** Separate from the stamp card — unlocked at ₱5,000 settled spend (1-year validity, 5% off entire order online & POS, complimentary birth-month drink, permanent `card_number` + rotating `pass_number`, vertical digital & printable QR card with clickable **Card Front / QR Back** toggle, and VIP-exclusive announcements)
- Taste profile (SCA Flavor Wheel), saved addresses, favorites, order tracking, notification preferences (categories + quiet hours + Web/FCM push), and **App Updates** card (installed version, OTA bundle version, manual **Check for Updates**)

### Staff Operations (`/staff/*`)
- **Barista Queue (`/staff/barista`)** & **Kitchen Display (`/staff/kitchen`)** with live Pusher updates, smart station routing, and alert bell chime
- **POS (`/staff/pos`)** with Arbiter Pass & Loyalty QR scanning, customizable add-ons/sizes, offline queue, and walk-in receipt printing
- **Employee Self-Service (`/staff/me`)** with **1 km geofenced Clock-In/Out**, shifts, tasks, leave requests, barista sensory reference, push toggle, and **App Updates** card

### Management & Admin Console (`/manage/*`)
- **Workforce (`/manage/workforce/*`):** Overview, shift scheduler, team management, and inventory tracking
- **Admin (`/manage/admin/*`):** Dashboard analytics, Catalog manager (with **Crop, Resize & Straighten** image editor, category/size/add-on controls, and Combo Set options), Orders, Users, **Arbiter Pass** approvals/reissue/printing, Announcements (pinned/expiry/VIP-only), Inbox, and Reports
- **System Settings (`/manage/admin/settings`):** Contact & socials, operating hours, delivery & GCash, Arbiter Pass VIP rules, clock-in geofence, Combo Set configuration, automated reminders, **Admin Milestone Manager** (CRUD, photo upload/crop, reorder, and 1-click import of the 7 official milestones), raw config keys, and **App Updates** card

### System Administrator Plane (`/system/*`, `super-admin` only)
- System overview, audit logs, active sessions & impersonation, feature kill-switches & maintenance banner, RBAC matrix, integrations health (Pusher, Google OAuth, Web Push, FCM, Mail), diagnostics & Storage Hygiene (including `timeline/`), security controls, privacy tools, and backups

---

## Repository Structure

```text
ArbiterCoffeeHUB/
├── .github/workflows/          # ci.yml, deploy.yml, mobile-build.yml
├── backend/                    # Laravel 12 API
│   ├── app/                    # Controllers, Services, Channels (WebPush/FCM), Models, Notifications
│   ├── config/                 # services.php (VAPID, FCM, Google), cors.php, broadcasting
│   ├── database/migrations/    # 68 migrations (including device_tokens)
│   ├── routes/api.php          # REST API v1 routes
│   └── tests/                  # 60 PHPUnit test files
├── docs/                       # MOBILE_APP_SETUP.md, brand assets & plans
└── frontend/                   # Vite + React 19 + TypeScript PWA & Capacitor 8
    ├── android/                # Native Android project + ApkUpdaterPlugin.java
    ├── ios/                    # Native iOS Capacitor project
    ├── public/                 # Icons, self-hosted fonts, Arbiter Pass blanks, .htaccess
    ├── scripts/package-ota.mjs # Packages dist/ota/bundles/*.zip & latest.json
    └── src/                    # Pages, components, contexts, lib helpers & Vitest tests
```

---

## Local Development

### Prerequisites
- PHP **8.2+** and Composer
- Node.js **22+** and npm *(required for Capacitor 8)*

### Backend (`backend/`)
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve
```

### Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```

---

## Verification & Build Commands

### Backend Tests (SQLite in-memory)
```bash
cd backend
# Linux / macOS:
DB_CONNECTION=sqlite DB_DATABASE=:memory: php vendor/bin/phpunit
# Windows PowerShell:
$env:DB_CONNECTION='sqlite'; $env:DB_DATABASE=':memory:'; php vendor/bin/phpunit
```

### Frontend Checks, Build & OTA Packaging
```bash
cd frontend
npm run typecheck      # tsc -b --noEmit
npm test               # Vitest unit tests (18 files, 86 tests)
npm run build          # TypeScript + Vite production PWA build
npm run ota:package    # Generate dist/ota/bundles/<version>.zip + latest.json
```

### Mobile (Capacitor 8)
```bash
cd frontend
npm run mobile:sync          # Build & sync both Android and iOS
npm run mobile:sync:android  # Build & sync Android only
npm run mobile:sync:ios      # Build & sync iOS only
npm run mobile:android       # Open in Android Studio
npm run mobile:ios           # Open in Xcode (macOS)
```

---

## CI/CD & Mobile Distribution

| Workflow | Trigger | Purpose |
| :--- | :--- | :--- |
| [ci.yml](.github/workflows/ci.yml) | Pull requests / CI checks | Backend & frontend verification |
| [deploy.yml](.github/workflows/deploy.yml) | Push to `main` (or manual) | Runs tests, builds PWA, packages OTA bundle, syncs `PUSHER_*` & `FCM_SERVICE_ACCOUNT_BASE64` to Hostinger `.env`, deploys backend/frontend, runs migrations & `optimize` |
| [mobile-build.yml](.github/workflows/mobile-build.yml) | Manual dispatch | Builds signed Android `apk-release` / `aab-release` / `apk-debug` (injecting dynamic `versionCode`/`versionName` & `google-services.json`), verifies iOS compile, and optionally publishes APK + `android-latest.json` to `arbitercoffeeshop.com/downloads/` |

### Key GitHub Secrets (names only — never commit values)
- **Hostinger deploy:** `HOSTINGER_HOST`, `HOSTINGER_PORT`, `HOSTINGER_USER`, `HOSTINGER_SSH_KEY`, `HOSTINGER_BACKEND_PATH`, `HOSTINGER_FRONTEND_PATH`, `HOSTINGER_PHP_BIN`
- **Realtime:** `PUSHER_APP_ID`, `PUSHER_APP_KEY`, `PUSHER_APP_SECRET`, `PUSHER_APP_CLUSTER`
- **Android signing & FCM:** `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `FIREBASE_GOOGLE_SERVICES_JSON_BASE64`, `FCM_SERVICE_ACCOUNT_BASE64`

### Scheduled Reminders Cron (Hostinger)
Add this single cron entry in Hostinger hPanel so Laravel's scheduler executes automatically:
```bash
* * * * * /usr/bin/php /path/to/backend/artisan schedule:run >> /dev/null 2>&1
```
This runs `reminders:dispatch --scope=frequent` every 5 minutes, `reminders:dispatch --scope=daily` daily at 08:30 (Asia/Manila), and `notifications:prune --days=90 --dispatch-days=180` every Sunday at 03:30 (Asia/Manila).

For full \$0 direct APK distribution, self-hosted OTA, and Firebase setup instructions, see [docs/MOBILE_APP_SETUP.md](docs/MOBILE_APP_SETUP.md).
