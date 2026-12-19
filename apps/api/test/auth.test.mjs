import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_api_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin@kubo.test";
const adminPassword = "administrator-password";
const origin = "http://127.0.0.1:3000";
const authSecret = "test-better-auth-secret-with-32chars-min";

process.env.DATABASE_URL = databaseUrl;
process.env.WEB_ORIGINS = origin;
process.env.BETTER_AUTH_URL = origin;
process.env.BETTER_AUTH_SECRET = authSecret;
process.env.KUBO_ADMIN_EMAIL = adminEmail;
process.env.KUBO_ADMIN_PASSWORD = adminPassword;
process.env.KUBO_ADMIN_NAME = "Administrador";

let app;
let baseUrl;
let prisma;
let auth;
let passwordResetMail;

function cookiePair(setCookie, name) {
  return setCookie.find((item) => item.startsWith(`${name}=`))?.split(";")[0] ?? "";
}

function cookieHeader(pairs) {
  return pairs.filter(Boolean).join("; ");
}

async function request(path, { method = "GET", body, cookies = "", csrf = "", requestOrigin = origin } = {}) {
  const headers = {};
  if (requestOrigin) headers.origin = requestOrigin;
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookies) headers.cookie = cookies;
  if (csrf) headers["x-csrf-token"] = csrf;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    payload: text ? JSON.parse(text) : null,
    setCookie: response.headers.getSetCookie(),
  };
}

async function issueCsrf(sessionCookies = "") {
  const response = await request("/api/v1/auth/csrf", { cookies: sessionCookies });
  assert.equal(response.status, 200, JSON.stringify(response.payload));
  return {
    token: response.payload.csrfToken,
    cookie: cookiePair(response.setCookie, "kubo_csrf"),
  };
}

async function authorized(sessionCookies) {
  const csrf = await issueCsrf(sessionCookies);
  return {
    cookies: cookieHeader([sessionCookies, csrf.cookie]),
    csrf: csrf.token,
  };
}

async function signIn(email, password) {
  try {
    const response = await auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
    });
    const setCookie = response.headers.getSetCookie?.() ?? [];
    const session =
      cookiePair(setCookie, "better-auth.session_token") ||
      cookiePair(setCookie, "__Secure-better-auth.session_token");
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    return {
      status: response.status,
      payload,
      session,
      cookies: session,
    };
  } catch (error) {
    const statusCode = error?.statusCode ?? error?.status;
    if (statusCode === 401 || statusCode === "UNAUTHORIZED") {
      return {
        status: 401,
        payload: error.body ?? { code: "invalid_credentials" },
        session: "",
        cookies: "",
      };
    }
    throw error;
  }
}

async function adminLogin() {
  const response = await signIn(adminEmail, adminPassword);
  assert.equal(response.status, 200, JSON.stringify(response.payload));
  assert.ok(response.session);
  return response;
}

before(async () => {
  ensureDatabase(databaseName);
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: new URL("../../../packages/database", import.meta.url),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
  const { PrismaClient } = require("@prisma/client");
  const { seedFoundation } = require("../../../packages/database/dist/seed.js");
  prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
  );
  process.env.KUBO_STORAGE_DIR = process.env.KUBO_STORAGE_DIR || `/tmp/kubo-maker-api-test-storage`;

  await seedFoundation(prisma, process.env);

  const authModule = await import("@kubo-maker/auth");
  auth = authModule.createAuth(prisma);
  passwordResetMail = authModule.passwordResetMail;
  passwordResetMail.sent.length = 0;

  const { Test } = require("@nestjs/testing");
  const { AppModule } = require("../dist/app.module.js");
  const { configureApplication } = require("../dist/app.setup.js");
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  configureApplication(app);
  await app.listen(0, "127.0.0.1");
  baseUrl = await app.getUrl();
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

test("login does not reveal whether an account exists", async () => {
  const admin = await adminLogin();
  const roles = await request("/api/v1/roles", { cookies: admin.cookies });
  const sales = roles.payload.roles.find((role) => role.name === "Ventas");
  const created = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Sonda", email: "probe@kubo.test", password: "probe-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));

  const missing = await signIn("missing@kubo.test", adminPassword);
  const wrong = await signIn("probe@kubo.test", "wrong-password");
  assert.equal(missing.status, 401);
  assert.equal(wrong.status, 401);
});

test("password policy, permissions, lockout, idle expiry, and audit redaction", async () => {
  const admin = await adminLogin();
  const roles = await request("/api/v1/roles", { cookies: admin.cookies });
  const sales = roles.payload.roles.find((role) => role.name === "Ventas");
  const production = roles.payload.roles.find((role) => role.name === "Producción");

  const short = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Corta", email: "short@kubo.test", password: "123456789", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(short.status, 400);
  assert.equal(short.payload.code, "password_policy");

  const salesUser = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Ventas Uno", email: "sales@kubo.test", password: "sales-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(salesUser.status, 201, JSON.stringify(salesUser.payload));
  const productionUser = await request("/api/v1/users", {
    method: "POST",
    body: {
      name: "Producción Uno",
      email: "production@kubo.test",
      password: "production-password",
      roleId: production.id,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(productionUser.status, 201, JSON.stringify(productionUser.payload));

  for (const email of ["sales@kubo.test", "production@kubo.test"]) {
    const password = email.startsWith("sales") ? "sales-password" : "production-password";
    const session = await signIn(email, password);
    assert.equal(session.status, 200);
    const users = await request("/api/v1/users", { cookies: session.cookies });
    assert.equal(users.status, 403);
    const auditDenied = await request("/api/v1/audit-logs", { cookies: session.cookies });
    assert.equal(auditDenied.status, 403);
  }

  const audit = await request("/api/v1/audit-logs", { cookies: admin.cookies });
  assert.equal(audit.status, 200);
  const auditJson = JSON.stringify(audit.payload);
  assert.equal(auditJson.includes("sales-password"), false);
  assert.equal(auditJson.includes("passwordHash"), false);

  const lockedUser = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Bloqueo", email: "lock@kubo.test", password: "lock-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(lockedUser.status, 201);
  for (let index = 0; index < 5; index += 1) {
    const failed = await signIn("lock@kubo.test", "wrong-password");
    assert.equal(failed.status, 401);
  }
  const whileLocked = await signIn("lock@kubo.test", "lock-password");
  assert.equal(whileLocked.status, 401);
  const locked = await prisma.user.findUniqueOrThrow({ where: { email: "lock@kubo.test" } });
  assert.equal(locked.failedAttempts, 5);
  assert.ok(locked.lockedUntil);

  await prisma.user.update({
    where: { id: locked.id },
    data: { failedAttempts: 0, lockedUntil: null },
  });
  const unlocked = await signIn("lock@kubo.test", "lock-password");
  assert.equal(unlocked.status, 200);

  const idleUser = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Inactividad", email: "idle@kubo.test", password: "idle-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(idleUser.status, 201);
  const idleSession = await signIn("idle@kubo.test", "idle-password");
  assert.equal(idleSession.status, 200);
  const issued = await prisma.session.findFirstOrThrow({ where: { userId: idleUser.payload.id } });
  const remainingMs = issued.expiresAt.getTime() - Date.now();
  assert.ok(remainingMs > 6 * 24 * 60 * 60 * 1000, `expected about 7 days, got ${remainingMs}ms`);
  assert.ok(remainingMs <= 7 * 24 * 60 * 60 * 1000 + 60_000);

  const fiveDays = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  await prisma.session.update({
    where: { id: issued.id },
    data: { expiresAt: fiveDays },
  });
  const stillValid = await request("/api/v1/auth/me", { cookies: idleSession.cookies });
  assert.equal(stillValid.status, 200);
  const afterApiCheck = await prisma.session.findFirstOrThrow({ where: { id: issued.id } });
  assert.equal(afterApiCheck.expiresAt.getTime(), fiveDays.getTime());

  await prisma.session.updateMany({
    where: { userId: idleUser.payload.id },
    data: { expiresAt: new Date("2020-01-01T00:00:00.000Z") },
  });
  const expired = await request("/api/v1/auth/me", { cookies: idleSession.cookies });
  assert.equal(expired.status, 401);
  assert.equal(expired.payload.code, "unauthenticated");
});

test("deactivation and role changes revoke sessions, and the last administrator remains", async () => {
  const admin = await adminLogin();
  const roles = await request("/api/v1/roles", { cookies: admin.cookies });
  const sales = roles.payload.roles.find((role) => role.name === "Ventas");
  const created = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Revocable", email: "revoke@kubo.test", password: "revoke-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const session = await signIn("revoke@kubo.test", "revoke-password");
  const deactivated = await request(`/api/v1/users/${created.payload.id}/active`, {
    method: "PATCH",
    body: { active: false },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(deactivated.status, 200, JSON.stringify(deactivated.payload));
  const me = await request("/api/v1/auth/me", { cookies: session.cookies });
  assert.equal(me.status, 401);
  const blocked = await signIn("revoke@kubo.test", "revoke-password");
  assert.equal(blocked.status, 401);

  const reactivated = await request(`/api/v1/users/${created.payload.id}/active`, {
    method: "PATCH",
    body: { active: true },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(reactivated.status, 200);
  const restored = await signIn("revoke@kubo.test", "revoke-password");
  assert.equal(restored.status, 200);
  const production = roles.payload.roles.find((role) => role.name === "Producción");
  const changed = await request(`/api/v1/users/${created.payload.id}`, {
    method: "PATCH",
    body: { roleId: production.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(changed.status, 200, JSON.stringify(changed.payload));
  const revoked = await request("/api/v1/auth/me", { cookies: restored.cookies });
  assert.equal(revoked.status, 401);

  const self = await request("/api/v1/auth/me", { cookies: admin.cookies });
  const removeAdmin = await request(`/api/v1/users/${self.payload.id}/active`, {
    method: "PATCH",
    body: { active: false },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(removeAdmin.status, 409);
  assert.equal(removeAdmin.payload.code, "last_administrator");
  const demoteAdmin = await request(`/api/v1/users/${self.payload.id}`, {
    method: "PATCH",
    body: { roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(demoteAdmin.status, 409);
  assert.equal(demoteAdmin.payload.code, "last_administrator");
});

test("password reset stays generic, single-use, and out of the audit payload", async () => {
  const admin = await adminLogin();
  const roles = await request("/api/v1/roles", { cookies: admin.cookies });
  const sales = roles.payload.roles.find((role) => role.name === "Ventas");
  const created = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Recuperación", email: "reset@kubo.test", password: "reset-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201);
  const session = await signIn("reset@kubo.test", "reset-password");
  assert.equal(session.status, 200);

  passwordResetMail.sent.length = 0;
  const known = await auth.api.requestPasswordReset({
    body: { email: "reset@kubo.test", redirectTo: "/reset-password" },
  });
  const unknown = await auth.api.requestPasswordReset({
    body: { email: "nobody@kubo.test", redirectTo: "/reset-password" },
  });
  assert.equal(known.status, true);
  assert.equal(unknown.status, true);
  assert.equal(passwordResetMail.sent.length, 1);
  const token = new URL(passwordResetMail.sent[0].resetUrl).searchParams.get("token");
  assert.ok(token);

  await auth.api.requestPasswordReset({
    body: { email: "reset@kubo.test", redirectTo: "/reset-password" },
  });
  const replacement = new URL(passwordResetMail.sent.at(-1).resetUrl).searchParams.get("token");
  assert.notEqual(replacement, token);
  await assert.rejects(
    () =>
      auth.api.resetPassword({
        body: { token, newPassword: "abandoned-password" },
      }),
    /invalid|expired|token/i,
  );

  await assert.rejects(
    () =>
      auth.api.resetPassword({
        body: { token: replacement, newPassword: "short" },
      }),
    /password|short|least/i,
  );

  await auth.api.resetPassword({
    body: { token: replacement, newPassword: "replacement-password" },
  });
  const oldSession = await request("/api/v1/auth/me", { cookies: session.cookies });
  assert.equal(oldSession.status, 401);
  assert.equal((await signIn("reset@kubo.test", "reset-password")).status, 401);
  assert.equal((await signIn("reset@kubo.test", "replacement-password")).status, 200);
  await assert.rejects(
    () =>
      auth.api.resetPassword({
        body: { token: replacement, newPassword: "another-replacement" },
      }),
    /invalid|expired|token/i,
  );

  const audit = await request("/api/v1/audit-logs", { cookies: admin.cookies });
  const auditJson = JSON.stringify(audit.payload);
  assert.equal(auditJson.includes(replacement), false);
  assert.equal(auditJson.includes("replacement-password"), false);
});

test("an administrator password change revokes sessions and unused reset tokens", async () => {
  const admin = await adminLogin();
  const roles = await request("/api/v1/roles", { cookies: admin.cookies });
  const sales = roles.payload.roles.find((role) => role.name === "Ventas");
  const created = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Rotación", email: "rotate@kubo.test", password: "rotate-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const session = await signIn("rotate@kubo.test", "rotate-password");
  assert.equal(session.status, 200);

  passwordResetMail.sent.length = 0;
  await auth.api.requestPasswordReset({
    body: { email: "rotate@kubo.test", redirectTo: "/reset-password" },
  });
  const token = new URL(passwordResetMail.sent[0].resetUrl).searchParams.get("token");
  const rotated = await request(`/api/v1/users/${created.payload.id}`, {
    method: "PATCH",
    body: { password: "rotated-password" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(rotated.status, 200, JSON.stringify(rotated.payload));
  assert.equal((await request("/api/v1/auth/me", { cookies: session.cookies })).status, 401);
  assert.equal((await signIn("rotate@kubo.test", "rotate-password")).status, 401);
  assert.equal((await signIn("rotate@kubo.test", "rotated-password")).status, 200);
  await assert.rejects(
    () =>
      auth.api.resetPassword({
        body: { token, newPassword: "another-rotated-password" },
      }),
    /invalid|expired|token/i,
  );
});

test("state-changing requests require a matching CSRF token and allowed origin", async () => {
  const admin = await adminLogin();
  const roles = await request("/api/v1/roles", { cookies: admin.cookies });
  const sales = roles.payload.roles.find((role) => role.name === "Ventas");
  const created = await request("/api/v1/users", {
    method: "POST",
    body: { name: "Csrf", email: "csrf@kubo.test", password: "csrf-password", roleId: sales.id },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201);

  const missing = await request(`/api/v1/users/${created.payload.id}`, {
    method: "PATCH",
    body: { name: "Sin CSRF" },
    cookies: admin.cookies,
  });
  assert.equal(missing.status, 403);
  assert.equal(missing.payload.code, "csrf");

  const csrf = await issueCsrf(admin.cookies);
  const foreign = await request(`/api/v1/users/${created.payload.id}`, {
    method: "PATCH",
    body: { name: "Origen extraño" },
    cookies: cookieHeader([admin.cookies, csrf.cookie]),
    csrf: csrf.token,
    requestOrigin: "https://evil.example",
  });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.payload.code, "origin");

  const updated = await request(`/api/v1/users/${created.payload.id}`, {
    method: "PATCH",
    body: { name: "Con CSRF" },
    cookies: cookieHeader([admin.cookies, csrf.cookie]),
    csrf: csrf.token,
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.payload));
});

test("GET /api/v1/health returns an ok status", async () => {
  const response = await request("/api/v1/health");
  assert.equal(response.status, 200);
  assert.deepEqual(response.payload, { status: "ok" });
});

test("audit logs are paginated newest first and filter by action, entity, and business date", async () => {
  process.env.KUBO_BUSINESS_TIMEZONE = "America/Mexico_City";
  const admin = await adminLogin();
  await prisma.auditLog.createMany({
    data: [
      {
        action: "page.audit.sample",
        entityType: "Widget",
        createdAt: new Date("2026-01-02T05:30:00.000Z"),
      },
      {
        action: "page.audit.sample",
        entityType: "Widget",
        createdAt: new Date("2026-01-02T06:30:00.000Z"),
      },
      {
        action: "page.audit.sample",
        entityType: "Gadget",
        createdAt: new Date("2026-01-03T05:30:00.000Z"),
      },
    ],
  });

  const newest = await request("/api/v1/audit-logs?action=page.audit.sample&limit=2&offset=0", {
    cookies: admin.cookies,
  });
  assert.equal(newest.status, 200, JSON.stringify(newest.payload));
  assert.equal(newest.payload.total, 3);
  assert.deepEqual(
    newest.payload.events.map((event) => event.createdAt),
    ["2026-01-03T05:30:00.000Z", "2026-01-02T06:30:00.000Z"],
  );

  const oldest = await request("/api/v1/audit-logs?action=page.audit.sample&limit=2&offset=2", {
    cookies: admin.cookies,
  });
  assert.equal(oldest.status, 200, JSON.stringify(oldest.payload));
  assert.equal(oldest.payload.total, 3);
  assert.deepEqual(
    oldest.payload.events.map((event) => event.createdAt),
    ["2026-01-02T05:30:00.000Z"],
  );

  const byEntity = await request(
    "/api/v1/audit-logs?action=page.audit.sample&entityType=Gadget&limit=20",
    { cookies: admin.cookies },
  );
  assert.equal(byEntity.status, 200, JSON.stringify(byEntity.payload));
  assert.equal(byEntity.payload.total, 1);
  assert.equal(byEntity.payload.events[0].entityType, "Gadget");

  const byDate = await request("/api/v1/audit-logs?action=page.audit.sample&date=2026-01-02&limit=20", {
    cookies: admin.cookies,
  });
  assert.equal(byDate.status, 200, JSON.stringify(byDate.payload));
  assert.equal(byDate.payload.total, 2);
  assert.deepEqual(
    byDate.payload.events.map((event) => event.entityType),
    ["Gadget", "Widget"],
  );
  assert.equal(byDate.payload.actions.includes("page.audit.sample"), true);
  assert.equal(byDate.payload.entityTypes.includes("Widget"), true);
  assert.equal(byDate.payload.entityTypes.includes("Gadget"), true);

  const previousDay = await request(
    "/api/v1/audit-logs?action=page.audit.sample&date=2026-01-01&limit=20",
    { cookies: admin.cookies },
  );
  assert.equal(previousDay.status, 200, JSON.stringify(previousDay.payload));
  assert.equal(previousDay.payload.total, 1);
  assert.equal(previousDay.payload.events[0].createdAt, "2026-01-02T05:30:00.000Z");

  const invalidDate = await request("/api/v1/audit-logs?date=2026-13-40", { cookies: admin.cookies });
  assert.equal(invalidDate.status, 400);
  assert.equal(invalidDate.payload.code, "validation");

  const invalidLimit = await request("/api/v1/audit-logs?limit=0", { cookies: admin.cookies });
  assert.equal(invalidLimit.status, 400);
  assert.equal(invalidLimit.payload.code, "validation");
});
