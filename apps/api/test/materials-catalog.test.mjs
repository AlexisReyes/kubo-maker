import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_materials_catalog_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-materials-catalog@kubo.test";
const adminPassword = "administrator-password";
const origin = "http://127.0.0.1:3000";

process.env.DATABASE_URL = databaseUrl;
process.env.WEB_ORIGINS = origin;
process.env.BETTER_AUTH_URL = origin;
process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-with-32chars-min";
process.env.KUBO_ADMIN_EMAIL = adminEmail;
process.env.KUBO_ADMIN_PASSWORD = adminPassword;
process.env.KUBO_ADMIN_NAME = "Administrador";
process.env.KUBO_BUSINESS_TIMEZONE = "America/Mexico_City";

let app;
let baseUrl;
let prisma;
let auth;

function cookiePair(setCookie, name) {
  return setCookie.find((item) => item.startsWith(`${name}=`))?.split(";")[0] ?? "";
}

function cookieHeader(pairs) {
  return pairs.filter(Boolean).join("; ");
}

async function request(pathName, { method = "GET", body, cookies = "", csrf = "", requestOrigin = origin } = {}) {
  const headers = {};
  if (requestOrigin) headers.origin = requestOrigin;
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookies) headers.cookie = cookies;
  if (csrf) headers["x-csrf-token"] = csrf;
  const response = await fetch(`${baseUrl}${pathName}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, payload: text ? JSON.parse(text) : null, setCookie: response.headers.getSetCookie() };
}

async function authorized(sessionCookies) {
  const csrf = await request("/api/v1/auth/csrf", { cookies: sessionCookies });
  assert.equal(csrf.status, 200, JSON.stringify(csrf.payload));
  return {
    cookies: cookieHeader([sessionCookies, cookiePair(csrf.setCookie, "kubo_csrf")]),
    csrf: csrf.payload.csrfToken,
  };
}

async function signIn(email, password) {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const session =
    cookiePair(setCookie, "better-auth.session_token") || cookiePair(setCookie, "__Secure-better-auth.session_token");
  return { status: response.status, cookies: session };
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
    "TRUNCATE TABLE quality_checks, material_consumptions, production_job_events, production_jobs, production_orders, cost_additional_items, cost_calculations, cost_profile_additional_items, cost_profile_materials, cost_profiles, margin_overrides, cost_settings, inventory_movements, material_lots, materials, printers, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
  );
  await seedFoundation(prisma, process.env);
  auth = (await import("@kubo-maker/auth")).createAuth(prisma);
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

test("material type is closed and brand spelling is reused", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);

  const fiber = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA fibra catálogo", materialType: "PLA-CF", brand: "Kubo" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(fiber.status, 201, JSON.stringify(fiber.payload));
  assert.equal(fiber.payload.materialType, "PLA-CF");
  assert.equal(fiber.payload.brand, "Kubo");

  const unknown = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "Tipo inventado", materialType: "WOOD" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(unknown.status, 400, JSON.stringify(unknown.payload));

  const reused = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA blanco catálogo", materialType: "PLA", brand: "kubo" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(reused.status, 201, JSON.stringify(reused.payload));
  assert.equal(reused.payload.brand, "Kubo");

  const updatedType = await request(`/api/v1/materials/${reused.payload.id}`, {
    method: "PATCH",
    body: { materialType: "WOOD" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(updatedType.status, 400, JSON.stringify(updatedType.payload));
});
