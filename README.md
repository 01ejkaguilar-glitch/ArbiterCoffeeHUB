# ArbiterCoffeeHUB

Full-stack application organized into separate `backend/` (Laravel API) and `frontend/` (React) directories.

## Directory Structure

```text
ArbiterCoffeeHUB/
├── backend/    # Laravel 12 API & server application
├── docs/       # Project plans & UI/UX roadmap (frontend_ui_ux_plan.md)
└── frontend/   # Vite + React + TypeScript PWA client application
```

## Local Development

### Backend (`backend/`)
```bash
cd backend
composer install
php artisan serve
```

### Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```

### Production Build (`frontend/`)
```bash
cd frontend
npm run build
```

### Verification (`frontend/`)
```bash
cd frontend
npm run typecheck
npm test
# Optional E2E & Lighthouse checks (after building):
npx playwright test
npx @lhci/cli autorun --config=lighthouserc.json
```
