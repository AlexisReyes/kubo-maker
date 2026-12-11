# Web and API share this image because production binds the API to 127.0.0.1.
# Next is the only published process. TLS stays on the host reverse proxy.

FROM node:24-bookworm-slim AS build

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates g++ make openssl python3 \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/auth/package.json packages/auth/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/database/package.json packages/database/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/database/prisma packages/database/prisma

# Present only so `prisma generate` can read the schema. Not a runtime secret.
ENV DATABASE_URL=postgresql://build:build@127.0.0.1:5432/kubo_maker

# The mount survives lockfile changes and is not copied into the image.
# locked: the npm cache is not safe for concurrent writers.
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
  npm ci

COPY . .

# Next serializes rewrites and security headers while building. The auth values
# exist only for this command: they are not image environment.
ENV NODE_ENV=production \
  API_URL=http://127.0.0.1:4000 \
  API_LISTEN_HOST=127.0.0.1 \
  COOKIE_SECURE=true \
  WEB_ORIGINS=https://build.invalid \
  KUBO_STORAGE_DIR=/var/lib/kubo-maker/production/storage \
  NEXT_TELEMETRY_DISABLED=1

# Cache mounts survive source changes and stay out of the image.
# locked: npm and the Next cache are not safe for concurrent writers.
# The rm is a separate instruction: deleting the mount target would wipe the
# persistent Next cache. This layer is the filesystem the runtime stage copies.
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    --mount=type=cache,target=/app/apps/web/.next/cache,sharing=locked \
  BETTER_AUTH_URL=https://build.invalid \
  BETTER_AUTH_SECRET=docker-build-only-secret-not-used-at-runtime \
  npm run build \
  && npm prune --omit=dev \
  && npm install --no-save --package-lock=false prisma@6.19.3 \
  && test -f apps/api/dist/main.js \
  && test -f apps/web/.next/BUILD_ID \
  && test -f node_modules/.bin/prisma \
  && node -e "require('argon2'); require('@prisma/client')"

RUN rm -rf apps/web/.next/cache

FROM node:24-bookworm-slim AS runtime

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl tini \
  && rm -rf /var/lib/apt/lists/* \
  && command -v setpriv \
  && command -v tini \
  && mkdir -p /var/lib/kubo-maker/production/storage \
  && chown node:node /var/lib/kubo-maker /var/lib/kubo-maker/production /var/lib/kubo-maker/production/storage

ENV NODE_ENV=production \
  API_URL=http://127.0.0.1:4000 \
  API_LISTEN_HOST=127.0.0.1 \
  PORT=3000 \
  NEXT_TELEMETRY_DISABLED=1

COPY --from=build --chown=node:node /app /app

RUN chmod 755 /app/scripts/docker-entrypoint.sh

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "const port=(process.env.PORT||'3000').trim(); fetch('http://127.0.0.1:'+port+'/api/v1/health').then((response)=>process.exit(response.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["tini", "--", "/app/scripts/docker-entrypoint.sh"]
CMD ["start"]
