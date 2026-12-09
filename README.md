# Kubo Maker

Kubo Maker is a responsive operations platform for the 3D-printing workflow. The repository is being built as a local-first MVP monorepo.

## Local development

Requirements: Node.js 24, npm, and Docker Compose. The Compose file starts PostgreSQL only; the web and API run on the host.

1. Install workspace dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `BETTER_AUTH_SECRET` to a random value of at least 32 characters (`npx auth@latest secret` works). Keep `BETTER_AUTH_URL` at `http://127.0.0.1:3000` for local HTTP. Set `KUBO_STORAGE_DIR` to a writable local directory for product photographs.
3. Start PostgreSQL with `docker compose up -d db`.
4. Apply migrations with `DATABASE_URL=postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/kubo_maker npm run db:migrate`.
5. Seed roles and the first administrator. Set `KUBO_ADMIN_EMAIL`, `KUBO_ADMIN_PASSWORD` (at least 10 characters), and optionally `KUBO_ADMIN_NAME`, then run `npm run db:seed`. The seed does not create a default password. Set `KUBO_BUSINESS_TIMEZONE` (for example `America/Mexico_City`) so quote validity and printed dates use the business calendar.
6. Start the API with `npm run dev:api`.
7. Start the web application with `npm run dev:web`.

Compose uses local-development-only database credentials and binds PostgreSQL to `127.0.0.1:5433` on the host (`5432` inside the container). Override the `POSTGRES_*` environment variables when needed. Do not reuse these local defaults in production. Compose uses `pull_policy: never`; the PostgreSQL image must already be present locally. The `production` profile runs the web and API image and is not part of `docker compose up -d db`. See [docs/despliegue.md](docs/despliegue.md).

Authentication uses Better Auth with email and password. The Next.js app serves `/api/auth/*`; NestJS remains the authority for `/api/v1` permissions, user administration, and audit. Password recovery is verified with a simulated mail adapter. It records the reset link for tests and prints it outside the test environment. It does not send email. The web and API share `http://127.0.0.1:3000` through a Next.js rewrite to `http://127.0.0.1:4000`. Override `API_URL` or `WEB_ORIGINS` when those local addresses change. Session cookies are `Secure` only when `COOKIE_SECURE=true`; leave it unset for this local HTTP setup and set it for any HTTPS deployment. Production startup rejects insecure configuration; see [docs/despliegue.md](docs/despliegue.md).

Public sign-up stays disabled. New users are created by an administrator from the panel.

## Verification

From the repository root: `npm run verify` (lint, typecheck, and tests). Database-backed tests need Compose PostgreSQL. Backup and restore helpers: `npm run backup` and `npm run restore` (see deployment docs).

## Project roadmap

See [docs/roadmap.md](docs/roadmap.md) for the approved MVP phases, acceptance boundaries, and current delivery status. Hardening design: [docs/endurecimiento-lanzamiento.design.md](docs/endurecimiento-lanzamiento.design.md).
