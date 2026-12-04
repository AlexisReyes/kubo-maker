import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_critical_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-critical@kubo.test";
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
let storageDir;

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

async function createRoleUser(adminCookies, roleName, email) {
  const roles = await request("/api/v1/roles", { cookies: adminCookies });
  const role = roles.payload.roles.find((item) => item.name === roleName);
  const created = await request("/api/v1/users", {
    method: "POST",
    body: { name: roleName, email, password: "role-password", roleId: role.id },
    ...(await authorized(adminCookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  const login = await signIn(email, "role-password");
  assert.equal(login.status, 200);
  return login.cookies;
}

before(async () => {
  storageDir = await mkdtemp(path.join(tmpdir(), "kubo-critical-"));
  process.env.KUBO_STORAGE_DIR = storageDir;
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
    "TRUNCATE TABLE quality_checks, material_consumptions, production_job_events, production_jobs, production_orders, payments, order_items, orders, cost_additional_items, cost_calculations, quote_items, quotes, cost_profile_additional_items, cost_profile_materials, cost_profiles, margin_overrides, cost_settings, inventory_movements, material_lots, materials, printers, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
  );
  await prisma.documentSequence.updateMany({ data: { nextValue: 1 } });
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
  if (storageDir) await rm(storageDir, { recursive: true, force: true });
});

test("critical path: permissions, FIFO race, partial payment, quote snapshot, quality reject, audit hygiene", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-critical@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-critical@kubo.test");

  assert.equal((await request("/api/v1/users", { cookies: sales })).status, 403);
  assert.equal((await request("/api/v1/quotes", { cookies: production })).status, 403);
  assert.equal(
    (
      await request("/api/v1/production/orders", {
        method: "POST",
        body: { orderId: "00000000-0000-4000-8000-000000000099" },
        ...(await authorized(sales)),
      })
    ).status,
    403,
  );

  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Crítico" },
    ...(await authorized(admin.cookies)),
  });
  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: "Pieza crítica",
      sku: "CRIT-001",
      salePrice: "150.00",
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: { name: "Cliente crítico", phone: null, email: null, notes: null },
    ...(await authorized(sales)),
  });

  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA crítico", materialType: "PLA" },
    ...(await authorized(admin.cookies)),
  });
  await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 1000, purchaseCost: 200, receivedAt: "2026-01-01T00:00:00.000Z" },
    ...(await authorized(admin.cookies)),
  });
  const printer = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Crítica-1", powerKw: "0.3" },
    ...(await authorized(admin.cookies)),
  });
  const settings = await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: "2.5",
      laborRateHour: "80",
      globalWastePercentage: "0",
      defaultMargin: "40",
      roundingMode: "INTEGER",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(settings.status, 201, JSON.stringify(settings.payload));

  const priced = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      productId: product.payload.id,
      printerId: printer.payload.id,
      printHours: 1,
      laborHours: 0.25,
      materials: [{ materialId: material.payload.id, weightG: 100 }],
      additionalItems: [],
    },
    ...(await authorized(sales)),
  });
  assert.equal(priced.status, 201, JSON.stringify(priced.payload));
  const originalSuggested = priced.payload.calculation.suggestedPrice;

  const draft = await request("/api/v1/quotes", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      notes: null,
      validUntil: "2099-12-31",
      discount: { type: null, value: null },
      items: [
        {
          productId: product.payload.id,
          description: product.payload.name,
          quantity: "1",
          unitPrice: "150.00",
          isCustom: false,
          discount: { type: null, value: null },
        },
        {
          productId: product.payload.id,
          description: `${product.payload.name} B`,
          quantity: "1",
          unitPrice: "150.00",
          isCustom: false,
          discount: { type: null, value: null },
        },
      ],
    },
    ...(await authorized(sales)),
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.payload));
  assert.equal(draft.payload.total, "300.00");

  await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "SENT" },
    ...(await authorized(sales)),
  });
  await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "ACCEPTED" },
    ...(await authorized(sales)),
  });

  await request(`/api/v1/products/${product.payload.id}`, {
    method: "PATCH",
    body: { salePrice: "999.00" },
    ...(await authorized(admin.cookies)),
  });
  await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: "99",
      laborRateHour: "200",
      globalWastePercentage: "0",
      defaultMargin: "10",
      roundingMode: "INTEGER",
    },
    ...(await authorized(admin.cookies)),
  });
  const historicalQuote = await request(`/api/v1/quotes/${draft.payload.id}`, { cookies: sales });
  assert.equal(historicalQuote.payload.total, "300.00");
  assert.equal(historicalQuote.payload.items[0].unitPrice, "150.00");
  const frozenCalculation = await prisma.costCalculation.findUnique({
    where: { id: priced.payload.calculation.id },
  });
  assert.equal(frozenCalculation.suggestedPrice.toFixed(2), originalSuggested);

  const order = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: customer.payload.name,
      deliveryPhone: null,
      deliveryAddress: { line1: "Calle 1", line2: null, city: "CDMX", state: "CDMX", postalCode: "01000", notes: null },
    },
    ...(await authorized(sales)),
  });
  assert.equal(order.status, 201, JSON.stringify(order.payload));
  assert.equal(order.payload.balance, "300.00");
  assert.equal(order.payload.paymentCoverage, "UNPAID");

  const partial = await request("/api/v1/payments", {
    method: "POST",
    body: {
      orderId: order.payload.id,
      paymentMethod: "CASH",
      amount: "100.00",
      paidAt: "2026-12-03T18:00:00.000Z",
      reference: null,
      notes: "Anticipo",
    },
    ...(await authorized(sales)),
  });
  assert.equal(partial.status, 201, JSON.stringify(partial.payload));
  assert.equal(partial.payload.order.balance, "200.00");
  assert.equal(partial.payload.order.paymentCoverage, "PARTIAL");

  const created = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: order.payload.id },
    ...(await authorized(production)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  assert.equal(created.payload.jobs.length, 2);
  const [jobA, jobB] = created.payload.jobs;

  await request(`/api/v1/production/jobs/${jobA.id}/assign`, {
    method: "POST",
    body: { printerId: printer.payload.id },
    ...(await authorized(production)),
  });
  await request(`/api/v1/production/jobs/${jobB.id}/assign`, {
    method: "POST",
    body: { printerId: printer.payload.id },
    ...(await authorized(production)),
  });

  const authA = await authorized(production);
  const authB = await authorized(production);
  const [raceA, raceB] = await Promise.all([
    request(`/api/v1/production/jobs/${jobA.id}/start`, {
      method: "POST",
      body: { estimatedHours: "1.00", materials: [{ materialId: material.payload.id, quantityG: "1000" }] },
      ...authA,
    }),
    request(`/api/v1/production/jobs/${jobB.id}/start`, {
      method: "POST",
      body: { estimatedHours: "1.00", materials: [{ materialId: material.payload.id, quantityG: "1000" }] },
      ...authB,
    }),
  ]);
  assert.deepEqual([raceA.status, raceB.status].sort(), [201, 409]);

  const winner = raceA.status === 201 ? raceA : raceB;
  const winnerId = raceA.status === 201 ? jobA.id : jobB.id;
  assert.equal(winner.payload.status, "IN_PRODUCTION");
  assert.equal(winner.payload.consumptions[0].quantityG, "1000.0000");

  const finished = await request(`/api/v1/production/jobs/${winnerId}/finish`, {
    method: "POST",
    body: { actualHours: "1.25", notes: null },
    ...(await authorized(production)),
  });
  assert.equal(finished.status, 201, JSON.stringify(finished.payload));

  const rejected = await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: winnerId, result: "REJECTED", notes: "Warping" },
    ...(await authorized(production)),
  });
  assert.equal(rejected.status, 201, JSON.stringify(rejected.payload));
  assert.equal(rejected.payload.result, "REJECTED");

  const detail = await request(`/api/v1/production/orders/${created.payload.id}`, { cookies: production });
  assert.equal(detail.status, 200);
  assert.equal(detail.payload.jobs.find((job) => job.id === winnerId).qualityCheck.result, "REJECTED");
  assert.equal(
    (await request(`/api/v1/production/orders/${created.payload.id}/close`, { method: "POST", body: {}, ...(await authorized(production)) }))
      .status,
    409,
  );

  const audit = await request("/api/v1/audit-logs", { cookies: admin.cookies });
  assert.equal(audit.status, 200);
  const auditJson = JSON.stringify(audit.payload);
  assert.equal(auditJson.includes("role-password"), false);
  assert.equal(auditJson.includes(adminPassword), false);
  assert.equal(auditJson.includes("passwordHash"), false);
  assert.equal(auditJson.includes("better-auth.session_token"), false);
});
