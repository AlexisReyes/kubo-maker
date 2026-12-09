# Kubo Maker — OpenCode Notes

## Structure

- Node.js 24.x; npm workspaces are `apps/*` and `packages/*`. Run commands from the repository root.
- `apps/web` is Next.js; `apps/api` is NestJS. Next serves Better Auth `/api/auth/*` and rewrites `/api/v1/*` to the API (`API_URL`, default `http://127.0.0.1:4000`); the API enforces `/api/v1` permissions.
- `packages/database` owns the Prisma schema and migrations; `packages/auth` shares Better Auth setup; `packages/shared` contains shared types and domain logic.
- `docs/arquitectura-tecnica.md` is a proposal, not the current executable layout. Prefer the workspace manifests, scripts, and `README.md` when they differ.

## Local development

- Follow `README.md` → **Local development** for environment setup. Compose starts only PostgreSQL, bound to `127.0.0.1:5433`; `pull_policy: never` means the `postgres:16-alpine` image must already be present locally. The `production` profile in `compose.yaml` runs the app image; do not start it for local development.
- Start the database with `docker compose up -d db`. `npm run dev:api` builds once and starts the compiled API (not watch mode); `npm run dev:web` starts Next.js development mode.

## Verification

- From the root: `npm run verify` (lint, typecheck, test), or the individual `npm run lint` (Biome lint; formatting is disabled), `npm run typecheck`, `npm test`, and `npm run build`.
- `npm test` covers `shared`, `database`, and `api`; there is no web test script. Database tests need the Compose database and create/truncate dedicated databases such as `kubo_maker_seed_test`.
- Package test scripts build before running Node's test runner. For one shared test: `npm run build --workspace @kubo-maker/shared && node --test packages/shared/test/costing.test.mjs`.
- Production startup enforces HTTPS cookies, non-local secrets/storage, and `API_LISTEN_HOST=127.0.0.1`. Deployment contract: `docs/despliegue.md`. Backup/restore: `npm run backup` / `npm run restore` via Compose `pg_dump`.
