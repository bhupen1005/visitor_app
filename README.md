# Visitor App

A visitor management web app for an IT company.

- **Kiosk** (`/kiosk`): self-service tablet at reception, fullscreen browser, no login.
- **Staff** (`/staff/checkin`, `/staff/visits`): logged-in reception/security operate check-in on the visitor's behalf.
- **Employee** (`/employee`): hosts see their own visitor history.
- **Admin** (`/admin/*`): user management, all-visit search, audit log.

## Stack

- Frontend: React 18 + Vite + TypeScript (PWA)
- Backend: Node 20 + Fastify + TypeScript + Prisma
- DB: PostgreSQL 16
- Hosting: Single Linux VM via Docker Compose

## Quick start (Docker)

```bash
# 1. Build the stack
docker compose -f infra/docker-compose.yml build

# 2. Boot db + api + web (web is on http://localhost:8080)
docker compose -f infra/docker-compose.yml up -d

# 3. Seed an admin once on first boot
docker compose -f infra/docker-compose.yml exec api sh -c "pnpm exec tsx prisma/seed.ts"

# Default credentials: admin@visitorapp.local / password123
```

API is on http://localhost:4000, served behind nginx at http://localhost:8080/api/.

## Local dev (no Docker for frontend)

```bash
# install pnpm if needed
npm install -g pnpm
pnpm install

# DB only via Docker, app + api in dev mode on the host
docker compose -f infra/docker-compose.yml up -d db
cd apps/api
cp .env.example .env
pnpm prisma:migrate:deploy
pnpm prisma:seed
cd ../..

# build the shared package once
pnpm --filter @visitorapp/shared build

# in two terminals:
pnpm --filter api dev   # http://localhost:4000
pnpm --filter web dev   # http://localhost:5173
```

## Tests

```bash
pnpm test                    # backend + frontend unit (~33 tests, no DB needed)
pnpm --filter api test:integration   # ~22 tests, needs Postgres at $DATABASE_URL
pnpm --filter web test:e2e            # Playwright kiosk smoke (needs `npx playwright install` once)
```

## Workspace layout

```
apps/web        # React PWA
apps/api        # Fastify API
packages/shared # Shared TS types + Zod schemas
infra/          # docker-compose, nginx, prisma schema
```

## Branding

Three build-time env vars baked into the web image:

- `VITE_BRAND_LOGO_URL` — URL of the logo shown in the app shell
- `VITE_BRAND_PRIMARY` — primary brand color (used for `bg-brand`)
- `VITE_BRAND_ON_PRIMARY` — text color on top of primary (used for `text-brand-fg`)

Pass them via `--build-arg` or set in `infra/.env`.

## Deferred to v2+

Pre-registration with QR check-in · SMS notifications · in-app dashboard notification feed · NDA/signature capture · Government ID image + manual number · Vehicle details · Per-field retention auto-purge cron · Multi-location with per-location white-label · Live "who's on premises" dashboard · Per-employee polished history page · Search/filter audit log UI · Badge printing · Limited offline mode (IndexedDB queue) · OS-level kiosk lock + staff PIN · 2FA in UI.
