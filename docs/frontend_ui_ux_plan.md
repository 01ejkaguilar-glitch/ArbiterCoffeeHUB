# Arbiter Coffee Hub: Frontend UI/UX Plan (Laravel + React + PWA)

> **Last Updated:** 2026-12-07
> **Current Milestone:** Phases 0–6, Web Push Subscriptions & Reverb Real-Time Complete

## Development Status Summary

| Phase | Status | Highlights |
|---|---|---|
| **0. Foundation** | **Done** | Vite 7 + React 19 + TS + Tailwind v4 scaffold, brand tokens, API client with single-flight silent token refresh, AuthContext + `RequireAuth` / `RequireRole` / `GuestOnly` guards, layouts, and backend security/route fixes. |
| **1. Public Site** | **Done** | All 10 public routes (`/`, `/menu`, `/menu/:id`, `/beans`, `/about`, `/news`, `/visit`, `/contact`, `/inquiries`, `*`) built, typechecked, and verified. |
| **2. Customer Commerce** | **Done** | Auth + 2FA, guest + server synced CartDrawer, Checkout (dine-in / take-out / delivery + GCash/Cash), live polling Order Tracker, Order history + Reorder + Cancel Request, and Customer Account Portal (Overview, Rewards, Favorites, Addresses, Profile/Photo/Password, Notifications). |
| **3. PWA** | **Done** | Manifest (`#006837`), Workbox precache + `StaleWhileRevalidate` + `NetworkFirst`, `offline.html`, `push-sw.js` push handler, backend `push_subscriptions` migration + endpoints, browser `WebPushToggle`, install prompt, offline banner, and update toast. |
| **4. Staff Ops** | **Done** | Role-guarded dark-mode Staff Ops shell (`/staff/*`), Barista Kanban Console + bean stock adjuster, POS with offline localStorage queue + auto-sync + held orders + void/summary, Kitchen Display System (KDS) with aging timers & fullscreen, and Employee Self-Service (clock-in/out, tasks, shifts, leave requests). |
| **5. Workforce & Admin** | **Done** | Management shell (`/manage/*`), Weekly Shift Scheduler, Employees/Attendance/Leave Approvals/Tasks & Reviews, Inventory + Low-Stock Alerts, Admin Sales/Segment Analytics, Catalog CRUD, Users/Orders/Inbox, Reports + CSV Blob Export, System Settings, and Laravel Reverb (`laravel-echo` + `pusher-js`) live updates. |
| **6. Hardening** | **Done** | Bundle splitting, ErrorBoundary & Sentry monitoring, WCAG 2.2 AA skip links/modals, CI workflow, Lighthouse & Playwright configs. |

---

## 1. Backend Analysis

### Stack
| Layer | Technology |
|---|---|
| Framework | Laravel 12, PHP 8.2 |
| Auth | Sanctum bearer tokens, refresh token, 2FA, login lockout |
| RBAC | spatie/laravel-permission with roles `super-admin`, `admin`, `workforce-manager`, `barista`, `kitchen-staff`, `customer` |
| Realtime | Laravel Reverb (Pusher protocol) |
| Cache/Queue | Redis (predis), response-cache middleware |
| Payments | Gateway factory: GCash, Stripe, PayPal, Cash (Maya disabled) |
| Observability | Sentry, Prometheus `/metrics`, health checks |
| Docs | L5-Swagger (OpenAPI) |

The backend is **API-only** (`/api/v1/*`). `web.php` serves the sitemap, Blade login, and failed-jobs admin pages. The `frontend/` directory now houses the Vite + React + TypeScript PWA client, while root `public/` retains legacy assets (`manifest.json`, `service-worker.js`, `offline.html`, logos, fonts).

### API surface by domain → UI modules it powers
| Domain | Key endpoints | UI module | Status |
|---|---|---|---|
| Public catalog | `products`, `products/{id}/recipe`, `categories`, `coffee-beans`, `coffee-beans/featured`, `recommendations/homepage` | Landing, Menu, Product detail, Bean origins | **Integrated** |
| Public info | `settings/operating-hours`, `settings/contact-info`, `team-members`, `company-timeline`, `announcements` | About, Visit Us, Footer, News | **Integrated** |
| Lead capture | `contact`, `inquiries/barista-training`, `inquiries/arbiter-express`, `feedback` | Contact, Training & Express inquiry forms, Feedback | **Integrated** |
| Auth | `auth/register, login, logout, user, refresh-token, verify-2fa, forgot/reset-password` | Auth screens, 2FA | **Integrated** |
| Customer | `customer/dashboard, profile, picture, analytics, rewards, favorites, taste-preferences, addresses, payments, notifications, change-password, account` | Customer account area | **Integrated** (core portal) |
| Commerce | `cart/*`, `orders` (index, store, reorder, confirm, cancel-request), `payments/gcash, cash, {id}/status` | Cart drawer, Checkout, Order tracking | **Integrated** |
| Personalization | `recommendations/*`, `customer-insights/*` | "For you" rails, taste quiz | Partial (homepage guest recs live) |
| Barista | `barista/dashboard, orders/queue, orders/{id}/status, beans, performance, shift, tasks, featured-origins` + `pos/*` | Barista console + POS | **Integrated** (queue, beans, POS + offline sync) |
| Kitchen | `kitchen/dashboard, orders/queue, status, performance, inventory` | Kitchen Display System (KDS) | **Integrated** (dashboard, queue, status) |
| Workforce | `workforce/employees, attendance, shifts, weekly-schedule, tasks, leave-requests, performance, inventory` | Manager workspace | **Integrated** |
| Employee self-service | `employee/attendance/clock-in/out, shifts, tasks` | Staff mobile app (clock in, my shifts) | **Integrated** |
| Admin | `admin/users, orders, dashboard/stats, analytics/*, reports/* + export, system/config, products, inventory, coffee-beans, team, timeline, payments`, CRUD for categories, announcements, contacts, inquiries | Admin console | **Integrated** |
| Realtime channels | `user-orders-{id}`, `user-notifications-{id}`, `employee-{id}`; events `OrderCreated`, `OrderStatusUpdated`, `LowStockAlert`, `TaskAssigned`, `ShiftStarted`, `Product*` | Live order tracker, live queues, toasts | **Integrated** (`RealtimeContext.tsx`) |

Order lifecycle: `pending → confirmed → preparing → ready → completed`, plus `cancellation_requested` and `cancelled`. Order types: `dine-in`, `take-out`, `delivery`.

### Backend gaps checklist
- [x] Replace exposed Reverb keys/secrets in `backend/.env.example` with placeholders (`your-reverb-app-id`, `your-reverb-app-key`, `your-reverb-app-secret`), blank `APP_KEY` / `PUSHER_APP_KEY`, and remove duplicate DB block.
- [x] Rotate Reverb keys/secrets in local `backend/.env` & `backend/.env.production` *(deploy step: sync rotated keys to live server `.env` and `VITE_REVERB_APP_KEY`)*.
- [x] Remove stub `/password/reset` and `/password/email` routes from `backend/routes/web.php` (SPA uses `/api/v1/auth/*`).
- [x] Install `minishlink/web-push` and add `push_subscriptions` endpoints (`/notifications/subscribe`, `/unsubscribe`, `/subscription-status`, `/notifications/vapid-key`), `WebPushService`, `WebPushChannel`, and `OrderStatusNotification::toWebPush()`.
- [x] Restrict `/v1/test`, `/v1/workforce-test`, and `/v1/workforce/test` in `backend/routes/api.php` to `local` and `testing` environments.
- [x] Normalize `/inventory` routes across `barista`, `kitchen`, `workforce`, and `admin` prefixes (`low-stock/alert` before `{id}`, `->whereNumber('id')`, canonical SPA CRUD on `/workforce/inventory`).
- [x] Update `public/manifest.json` `theme_color` from `#2E7D32` to `#006837`.
- [x] Create idempotent `SystemConfigSeeder` (wired into `DatabaseSeeder`) with §3 business info *(deploy step: run `php artisan db:seed --class=SystemConfigSeeder --force` on production DB)*.

---

## 2. Architecture (Finalized)

**Selected:** **Option A — Separate Vite + React + TypeScript SPA in `frontend/`**, communicating with `/api/v1/*` via Sanctum bearer tokens.

### Frontend stack
- **Installed & Active (Phase 0–1):**
  - **React 19 + TypeScript + Vite 7** (`frontend/`)
  - **Tailwind CSS v4** (`@tailwindcss/vite`) with `@theme` brand tokens (`#1A1A1A`, `#006837`, `#009245`, `#FFFFFF`)
  - **TanStack Query v5** (`offlineFirst` mode) for server state and caching
  - **React Router v7** with route-level `lazy()` code splitting
  - **React Hook Form + Zod v4** (`@hookform/resolvers`) aligned with Laravel FormRequests
  - **motion** (micro-interactions) and **Lucide React** (icons)
  - **vite-plugin-pwa (Workbox)** for manifest generation, precaching, and runtime caching
  - **Vitest** for unit tests (`hours.test.ts`, `utils.test.ts`)
- **Planned (Phases 2–6):**
  - **Zustand** for cart & client UI state, **shadcn/ui (Radix)** primitives for complex interactive dialogs/drawers
  - **Laravel Echo + pusher-js** for Reverb WebSockets
  - **Recharts** for admin analytics, **Playwright** + **Lighthouse CI** + **Sentry React SDK** for hardening

```mermaid
flowchart LR
  subgraph Client["React PWA (frontend/)"]
    SW["Service Worker (Workbox)"]
    RQ["TanStack Query + IndexedDB"]
    UI["Role-based Apps: Public / Customer / Staff / Admin"]
  end
  UI --> RQ --> API["Laravel API /api/v1 (Sanctum)"]
  UI <-->|WebSocket| RV["Reverb"]
  SW -->|Push| WP["Web Push (VAPID)"]
  API --> DB[("MySQL")]
  API --> RD[("Redis")]
```

---

## 3. Design System

### Brand palette
| Token | Hex | Usage |
|---|---|---|
| `brand-black` | `#1A1A1A` | Primary text, dark surfaces, footer, KDS/POS dark mode |
| `brand-green-dark` | `#006837` | Primary actions, header, `theme_color`, focus rings |
| `brand-green` | `#009245` | Hover/active states, success, badges, highlights |
| `brand-white` | `#FFFFFF` | Backgrounds, text on green/black |

Derived neutrals (`ink-50` through `ink-900`) handle borders and muted copy; `leaf-50` / `leaf-100` provide soft green surfaces. White on `#006837` achieves ~7.0:1 contrast (AAA).

### Typography and feel
- **Playfair Display** for headings and **Inter** for UI/body, self-hosted in `frontend/public/fonts/`.
- `rounded-3xl` cards, soft shadows, branded `SmartImage` placeholders until real product photos are uploaded, and `prefers-reduced-motion` support.

### Business info (single source of truth: `system_configs` → `/settings/contact-info`)
| Field | Value |
|---|---|
| Address | Behind House, 146 Bagong Bayan 2, Bongabong, 5211 Oriental Mindoro |
| Map | `12.751724280270828, 121.48253475276138` (embedded Google Map + "Get Directions" deep link) |
| Phone | 0977 278 8903 (`tel:+639772788903`) |
| Email | arbitercoffee.ph@gmail.com |
| Facebook | https://www.facebook.com/profile.php?id=100085413528378 |
| Instagram | https://instagram.com/arbitercoffee.ph |
| TikTok | https://tiktok.com/@arbitercoffee.ph |
| Hours | Mon: **Closed** · Tue–Sun: **9:00 AM – 9:00 PM** (Asia/Manila) |

A live **"Open now / Closed · Opens Tue 9:00 AM"** badge renders in the header, Home hero, Menu hero, and Visit page (`OpenStatusBadge`). When closed, Phase 2 checkout will default to **scheduled orders** (`scheduled_time`).

---

## 4. Feature Plan by Experience

### 4.1 Public website (SEO + conversion)
- [x] **Home (`/`):** hero with CTA ("Explore the Menu", "Visit Us"), live open/closed badge, dine-in/take-out/delivery banner, signature menu strip, featured beans, story section, latest news, and visit CTA.
- [ ] *Home enhancement:* surface `feedback/stats` social proof widget when feedback count threshold is met.
- [x] **Menu (`/menu`):** sticky category tabs on mobile/desktop, live search synced to URL, availability toggle, sorting, skeleton loaders, quick-add to cart, and `SmartImage` placeholders.
- [x] **Product detail (`/menu/:id`):** placeholder/image display, price, dine-in/take-out/delivery badges, customization chips, special instructions + Add to Cart, favorite toggle, brewing guide (`/products/{id}/recipe`), phone order CTA, and related products.
- [x] **Bean origins (`/beans`):** searchable bean catalog with dynamic `origin_country` filter pills and tasting notes.
- [x] **About (`/about`):** values section, API-driven company timeline, and team members.
- [x] **News & Promos (`/news`):** category filter tabs (`promo`, `event`, `news`, `update`) and accessible modal reader.
- [x] **Visit Us (`/visit`):** embedded Google Map, copy-address & directions actions, 7-day hours table with today highlighted, contact details, and socials.
- [x] **Contact & Inquiries (`/contact`, `/inquiries`):** Contact form (`/contact`), Quick Feedback card (`/feedback`), Barista Training (`/inquiries/barista-training`), and Arbiter Express (`/inquiries/arbiter-express`) with Zod validation and 422 field error mapping.
- [x] **SEO:** React 19 hoisted `<title>`, meta/OG tags, canonical URLs, `CafeOrCoffeeShop` JSON-LD with geo, hours, and socials (`Seo.tsx`), plus backend `sitemap.xml`.

### 4.2 Customer app (mobile-first, PWA — Phase 2)
- [x] Auth: register, login, 2FA, forgot/reset password, single-flight silent token refresh.
- [x] **Cart drawer/sheet** (with guest `localStorage` persistence + automatic server merge on sign-in).
- [x] **Checkout:** order type (dine-in / take-out / delivery in Bongabong), saved addresses + inline add address, scheduled pickup time (auto-defaults when closed), payment (GCash/Cash), order notes.
- [x] **Live order tracker:** visual stepper (`pending → confirmed → preparing → ready → completed`) with 10 s live polling while active.
- [ ] *Live tracker upgrade:* upgrade polling to Reverb WebSockets (`user-orders-{id}`) + Web Push when order is "Ready".
- [x] Order history, one-tap **reorder**, cancellation request.
- [x] Dashboard: stats, active order card, rewards/points and redemption, favorites.
- [x] Profile: avatar upload, addresses CRUD, change password.
- [x] Notification center (in-app notifications: mark read, mark all read, delete, clear all).
- [ ] *Optional Phase 2 additions:* taste-profile quiz & account deactivation modal.

### 4.3 Staff apps (tablet/landscape optimized — Phase 4)
- [x] **Barista console (`/staff/barista`):** live Kanban order queue (New/Confirmed, Preparing, Ready) with sound alerts, elapsed timers, one-tap status transitions, and coffee bean stock adjustment.
- [x] **POS (`/staff/pos`):** dark-mode product grid with large touch targets, dine-in/take-out, discounts (Senior/PWD/Staff/Promo), cash tendered & change calculator, hold/resume orders, shift summary & void, plus offline queue (`arbiter.pos_offline_queue`) with automatic sync on reconnect.
- [x] **Kitchen Display System (`/staff/kitchen`):** fullscreen dark mode, live ticket aging timers (green < 10m, amber 10–20m, red > 20m), sound alerts, and one-tap bump-to-complete.
- [x] **Employee self-service (`/staff/me`):** live Manila clock + Clock-In/Out button, monthly attendance summary, my tasks status toggles, my shifts schedule, and leave request submission/history.

### 4.4 Workforce manager (Phase 5)
- [x] Employees CRUD and stats, attendance table and summary, **weekly shift scheduler**, task assignment, leave approvals, performance reviews, inventory CRUD + stock adjust + logs with low-stock alerts (`LowStockAlert` toast via Reverb).

### 4.5 Admin console (Phase 5)
- [x] KPI dashboard & sales analytics (`daily_sales`, order types, payment methods, top products, customer segments).
- [x] Reports preview + authenticated **CSV export** (attendance, leave/OT, task completion, bean usage).
- [x] CRUD for users (roles, deactivate/reactivate), products, categories, coffee beans, announcements, contacts & inquiries inbox, order status updates.
- [x] **System settings:** live editors for `operating_hours` and `contact_info` (feeds §3) + config key management.

---

## 5. Responsive & Mobile UX Strategy
| Breakpoint | Layout | Status |
|---|---|---|
| `< 640px` (phone) | Bottom tab bar (currently Home · Menu · Beans · Visit · Contact; expands in Phase 2 for Cart/Orders/Account), safe-area padding, 44 px+ touch targets | **Implemented for Public Site** |
| `640–1024px` (tablet) | 2-column menu, side cart (Phase 2), **staff apps default to landscape** (Phase 4) | Public grid ready |
| `≥ 1024px` (desktop) | Sticky/transparent top nav, multi-column sections, admin sidebar layout (Phase 5) | Public nav ready |

## 6. PWA Strategy
- [x] **Manifest:** `theme_color #006837`, `background_color #FFFFFF`, maskable icons, shortcuts (Menu, Visit, Contact; add Orders/Cart/Clock-in in Phases 2 & 4).
- [x] **Caching (Workbox):** app shell precache, public API *StaleWhileRevalidate*, private API (`/orders`, `/cart`, `/customer`, `/notifications`) *NetworkFirst*, images *CacheFirst*.
- [ ] *Caching (Phase 4):* add Workbox Background Sync for offline POS/form queues.
- [x] **Offline:** browse cached menu/pages + branded [offline.html](file:///c:/Users/01ker/ArbiterCoffeeHUB/frontend/public/offline.html) + offline status banner.
- [x] **Install UX:** custom "Add to Home Screen" prompt on 2nd visit + iOS share-sheet instructions (`PwaPrompts.tsx`).
- [x] **Push:** VAPID web push subscription table + API (`subscribe`/`unsubscribe`/`subscription-status`), `push-sw.js` worker handler, and browser `WebPushToggle` for customer & staff notifications.
- [x] **Realtime:** Laravel Reverb (`laravel-echo` + `pusher-js`) live listeners for `user-orders-*`, `user-notifications-*`, `barista-orders`, `kitchen-orders`, and `inventory-alerts` with automatic polling fallback when Reverb keys aren't configured.
- [x] **Updates:** "New version available, refresh" toast via `useRegisterSW`.

## 7. Accessibility, Performance, Quality
- WCAG 2.2 AA: keyboard navigation, `#006837` focus rings, semantic landmarks, skip-to-content links (`#main`) on public, `/staff`, and `/manage` layouts, `aria-live` open status, modal Escape/backdrop/`aria-labelledby` handling.
- Unit tests: **23/23 passing** across 6 files (`monitoring.test.ts`, `hours.test.ts`, `auth.test.ts`, `posOfflineQueue.test.ts`, `webPush.test.ts`, `utils.test.ts`).
- Performance & Bundle Splitting: Rollup `manualChunks` (`vendor-react` `100.87 kB` gzip, `vendor-motion` `41.66 kB` gzip, `vendor-forms` `38.87 kB` gzip, `vendor-query` `32.78 kB` gzip), entry JS `41.00 kB` gzip, lazy `laravel-echo` / `pusher-js` import, zero `> 500 kB` chunk warnings.
- Error Handling & Observability: Root `ErrorBoundary` + `RouteErrorFallback` + `initGlobalErrorHandlers()` + `monitoring.ts` (`VITE_SENTRY_DSN` envelope reporting).
- CI & E2E Config: `.github/workflows/ci.yml`, `frontend/lighthouserc.json`, `frontend/playwright.config.ts`, `frontend/e2e/smoke.spec.ts`.

---

## 8. Actual Frontend Folder Structure
```text
frontend/
├── public/
│   ├── assets/        # arbiterlogo.png, arbiter-logo-white.png
│   ├── fonts/         # Inter & Playfair Display (.woff2)
│   ├── icons/         # logo72.png .. logo512.png
│   ├── favicon.ico
│   ├── offline.html   # branded offline fallback
│   └── robots.txt
├── src/
│   ├── app/           # router.tsx (lazy routes)
│   ├── components/
│   │   ├── layout/    # Header, Footer, MobileTabBar, PublicLayout
│   │   ├── pwa/       # PwaPrompts (offline, update, install)
│   │   ├── ui/        # Button, Field, primitives
│   │   └── ...        # Cards, Logo, OpenStatus, PageHero, Seo, SocialLinks
│   ├── config/        # brand.ts (colors, contact, hours, socials fallbacks)
│   ├── lib/           # api.ts, hours.ts, queries.ts, utils.ts + unit tests
│   ├── pages/         # Home, Menu, Product, Beans, About, News, Visit, Contact, Inquiries, NotFound
│   ├── styles/        # index.css (Tailwind v4 @theme tokens)
│   ├── types/         # api.ts
│   └── main.tsx
└── vite.config.ts     # Vite + Tailwind v4 + VitePWA config
```

## 9. Phased Roadmap
| Phase | Scope | Est. | Status |
|---|---|---|---|
| **0. Foundation** | Vite+TS scaffold, Tailwind tokens, API client + silent refresh, AuthContext, layouts, backend fixes from §1 | 1 wk | **Done** |
| **1. Public site** | Home, Menu, Product, Beans, About, Visit/Map, Contact/Inquiries, SEO/JSON-LD, open-now badge | 1.5 wk | **Done** |
| **2. Customer commerce** | Auth + 2FA, Cart, Checkout, GCash/Cash, Order tracking, history/reorder, profile, favorites, rewards, notifications | 2 wk | **Done** |
| **3. PWA** | Manifest, Workbox caching (`StaleWhileRevalidate` + `NetworkFirst`), offline, install prompt, Web Push + Reverb | 1 wk | **Done** |
| **4. Staff ops** | Barista queue, POS (offline sync), KDS, employee self-service | 2 wk | **Done** |
| **5. Workforce & Admin** | Scheduler, attendance, leave, reviews, inventory, admin CRUD, analytics, reports, settings | 2.5 wk | **Done** |
| **6. Hardening** | Bundle splitting, ErrorBoundary & Sentry monitoring, WCAG 2.2 AA polish, CI, Lighthouse & Playwright configs | 1 wk | **Done** |

---

## 10. Approved Decisions
1. **Architecture:** Separate **Vite React SPA** in `frontend/` communicating with the Laravel 12 API.
2. **Language:** **TypeScript** (`strict: true`).
3. **First Delivery Scope:** **Phase 0 + Phase 1 (Public Site)** with core PWA support *(completed)*.
4. **Delivery:** **Yes**, delivery is offered in Bongabong alongside dine-in and take-out.
5. **Brand Assets:** Use branded **placeholders** (`SmartImage` gradient tiles) until real product photos are supplied.
