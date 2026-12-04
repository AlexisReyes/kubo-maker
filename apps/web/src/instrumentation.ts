import { assertProductionConfig } from "@kubo-maker/shared";

export function register(): void {
  assertProductionConfig({
    nodeEnv: process.env.NODE_ENV,
    cookieSecure: process.env.COOKIE_SECURE,
    betterAuthUrl: process.env.BETTER_AUTH_URL,
    betterAuthSecret: process.env.BETTER_AUTH_SECRET,
    databaseUrl: process.env.DATABASE_URL,
    storageDir: process.env.KUBO_STORAGE_DIR,
    webOrigins: process.env.WEB_ORIGINS ?? process.env.WEB_ORIGIN,
    apiListenHost: process.env.API_LISTEN_HOST ?? "127.0.0.1",
  });
}
