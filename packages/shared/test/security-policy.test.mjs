import assert from "node:assert/strict";
import test from "node:test";
import {
  LOCKOUT_DURATION_MS,
  LOCKOUT_THRESHOLD,
  PASSWORD_MIN_LENGTH,
  SESSION_IDLE_MS,
  assertProductionConfig,
  clearedLoginFailures,
  hasPermission,
  isSessionIdle,
  nextFailedLogin,
  passwordMeetsPolicy,
  productionSecurityHeaders,
} from "../dist/index.js";

const validProduction = {
  nodeEnv: "production",
  cookieSecure: "true",
  betterAuthUrl: "https://app.example.com",
  betterAuthSecret: "production-secret-with-at-least-32-chars",
  databaseUrl: "postgresql://app:real-secret@db.internal:5432/kubo_maker",
  storageDir: "/var/lib/kubo-maker/storage",
  webOrigins: "https://app.example.com",
  apiListenHost: "127.0.0.1",
};

test("password policy requires at least 10 characters", () => {
  assert.equal(PASSWORD_MIN_LENGTH, 10);
  assert.equal(passwordMeetsPolicy("123456789"), false);
  assert.equal(passwordMeetsPolicy("1234567890"), true);
  assert.equal(passwordMeetsPolicy(""), false);
});

test("five failed logins lock the account for 15 minutes and success resets the counter", () => {
  const start = new Date("2026-06-01T12:00:00.000Z");
  let state = { failedAttempts: 0, lockedUntil: null };

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    state = nextFailedLogin(state, start);
    assert.equal(state.failedAttempts, attempt);
    assert.equal(state.lockedUntil, null);
  }

  state = nextFailedLogin(state, start);
  assert.equal(state.failedAttempts, LOCKOUT_THRESHOLD);
  assert.equal(state.lockedUntil?.toISOString(), new Date(start.getTime() + LOCKOUT_DURATION_MS).toISOString());
  assert.equal(LOCKOUT_DURATION_MS, 15 * 60 * 1000);

  const duringLock = nextFailedLogin(state, new Date(start.getTime() + 60 * 1000));
  assert.equal(duringLock.lockedUntil?.toISOString(), state.lockedUntil?.toISOString());
  assert.equal(duringLock.failedAttempts, LOCKOUT_THRESHOLD);

  const afterExpiry = nextFailedLogin(state, new Date(start.getTime() + LOCKOUT_DURATION_MS));
  assert.equal(afterExpiry.failedAttempts, 1);
  assert.equal(afterExpiry.lockedUntil, null);

  const cleared = clearedLoginFailures();
  assert.equal(cleared.failedAttempts, 0);
  assert.equal(cleared.lockedUntil, null);
});

test("a session expires at 7 days of inactivity", () => {
  const lastActivity = new Date("2026-06-01T12:00:00.000Z");
  assert.equal(SESSION_IDLE_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(isSessionIdle(lastActivity, new Date(lastActivity.getTime() + SESSION_IDLE_MS - 1)), false);
  assert.equal(isSessionIdle(lastActivity, new Date(lastActivity.getTime() + SESSION_IDLE_MS)), true);
});

test("permission checks use the permission key rather than the role name", () => {
  assert.equal(hasPermission(["users.manage"], "users.manage"), true);
  assert.equal(hasPermission(["audit.read"], "users.manage"), false);
  assert.equal(hasPermission([], "users.manage"), false);
});

test("production config guard is skipped outside production", () => {
  assert.doesNotThrow(() => assertProductionConfig({ nodeEnv: "development" }));
  assert.doesNotThrow(() => assertProductionConfig({ nodeEnv: "test" }));
  assert.doesNotThrow(() => assertProductionConfig({ ...validProduction, nodeEnv: undefined }));
});

test("production config guard accepts a hardened environment", () => {
  assert.doesNotThrow(() => assertProductionConfig(validProduction));
});

test("production config guard rejects insecure production settings", () => {
  assert.throws(
    () => assertProductionConfig({ ...validProduction, cookieSecure: "false" }),
    /COOKIE_SECURE/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, betterAuthUrl: "http://app.example.com" }),
    /BETTER_AUTH_URL/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, betterAuthUrl: "https://localhost" }),
    /BETTER_AUTH_URL/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, betterAuthUrl: "https://127.0.0.1" }),
    /BETTER_AUTH_URL/,
  );
  assert.throws(
    () =>
      assertProductionConfig({
        ...validProduction,
        betterAuthSecret: "replace-with-at-least-32-random-characters",
      }),
    /BETTER_AUTH_SECRET/,
  );
  assert.throws(
    () =>
      assertProductionConfig({
        ...validProduction,
        betterAuthSecret: "REPLACE_WITH_AT_LEAST_32_RANDOM_CHARACTERS",
      }),
    /BETTER_AUTH_SECRET/,
  );
  assert.throws(
    () =>
      assertProductionConfig({
        ...validProduction,
        betterAuthSecret: "too-short",
      }),
    /BETTER_AUTH_SECRET/,
  );
  assert.throws(
    () =>
      assertProductionConfig({
        ...validProduction,
        databaseUrl: "postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/kubo_maker",
      }),
    /DATABASE_URL/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, storageDir: "/tmp/kubo-maker-storage" }),
    /KUBO_STORAGE_DIR/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, storageDir: "relative/storage" }),
    /KUBO_STORAGE_DIR/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, webOrigins: "https://app.example.com,http://localhost:3000" }),
    /WEB_ORIGINS/,
  );
  assert.throws(
    () => assertProductionConfig({ ...validProduction, apiListenHost: "0.0.0.0" }),
    /API_LISTEN_HOST/,
  );
});

test("production security headers include HSTS only in production", () => {
  const development = productionSecurityHeaders("development");
  assert.equal(development["X-Content-Type-Options"], "nosniff");
  assert.equal(development["Referrer-Policy"], "no-referrer");
  assert.equal(development["X-Frame-Options"], "DENY");
  assert.equal(development["Strict-Transport-Security"], undefined);

  const production = productionSecurityHeaders("production");
  assert.equal(production["Strict-Transport-Security"], "max-age=31536000; includeSubDomains");
});
