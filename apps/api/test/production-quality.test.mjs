import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_production_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-production@kubo.test";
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
process.env.KUBO_STORAGE_DIR = "/tmp/kubo-production-test-storage";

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

async function createOpenOrder(adminCookies, salesCookies, skuSuffix) {
  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: `Cat ${skuSuffix}` },
    ...(await authorized(adminCookies)),
  });
  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: `Prod ${skuSuffix}`,
      sku: `SKU-${skuSuffix}`,
      salePrice: "100.00",
      productType: "STANDARD",
    },
    ...(await authorized(adminCookies)),
  });
  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: { name: `Cliente ${skuSuffix}`, phone: null, email: null, notes: null },
    ...(await authorized(salesCookies)),
  });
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
          unitPrice: "100.00",
          isCustom: false,
          discount: { type: null, value: null },
        },
        {
          productId: product.payload.id,
          description: `${product.payload.name} B`,
          quantity: "1",
          unitPrice: "50.00",
          isCustom: false,
          discount: { type: null, value: null },
        },
      ],
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.payload));
  await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "SENT" },
    ...(await authorized(salesCookies)),
  });
  await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "ACCEPTED" },
    ...(await authorized(salesCookies)),
  });
  const converted = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: customer.payload.name,
      deliveryPhone: null,
      deliveryAddress: { line1: "Calle 1", line2: null, city: "CDMX", state: "CDMX", postalCode: "01000", notes: null },
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(converted.status, 201, JSON.stringify(converted.payload));
  return converted.payload;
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
});

test("production jobs consume once, quality gates close, and permissions hold", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-production@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-production@kubo.test");

  assert.equal((await request("/api/v1/production/orders", { cookies: production })).status, 200);
  assert.equal(
    (await request("/api/v1/production/orders", { method: "POST", body: { orderId: "00000000-0000-4000-8000-000000000001" }, ...(await authorized(sales)) })).status,
    403,
  );

  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA producción", materialType: "PLA" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(material.status, 201, JSON.stringify(material.payload));
  await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 1000, purchaseCost: 300, receivedAt: "2026-01-01T00:00:00.000Z" },
    ...(await authorized(admin.cookies)),
  });
  const printer = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "P1", powerKw: "0.35" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(printer.status, 201, JSON.stringify(printer.payload));
  const inactive = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Off", powerKw: "0.2" },
    ...(await authorized(admin.cookies)),
  });
  await request(`/api/v1/costs/printers/${inactive.payload.id}/active`, {
    method: "PATCH",
    body: { isActive: false },
    ...(await authorized(admin.cookies)),
  });

  const order = await createOpenOrder(admin.cookies, sales, "P1");
  const eligible = await request("/api/v1/production/eligible-orders", { cookies: production });
  assert.equal(eligible.status, 200);
  assert.ok(eligible.payload.orders.some((item) => item.id === order.id));

  const created = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: order.id },
    ...(await authorized(production)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  assert.equal(created.payload.folio, "OF-000001");
  assert.equal(created.payload.jobs.length, 2);
  assert.equal(
    (await request("/api/v1/production/orders", { method: "POST", body: { orderId: order.id }, ...(await authorized(production)) })).status,
    409,
  );

  const jobA = created.payload.jobs[0];
  const jobB = created.payload.jobs[1];

  assert.equal(
    (
      await request(`/api/v1/production/jobs/${jobA.id}/assign`, {
        method: "POST",
        body: { printerId: inactive.payload.id },
        ...(await authorized(production)),
      })
    ).status,
    409,
  );

  const assigned = await request(`/api/v1/production/jobs/${jobA.id}/assign`, {
    method: "POST",
    body: { printerId: printer.payload.id },
    ...(await authorized(production)),
  });
  assert.equal(assigned.status, 201, JSON.stringify(assigned.payload));
  assert.equal(assigned.payload.status, "SCHEDULED");

  const insufficient = await request(`/api/v1/production/jobs/${jobA.id}/start`, {
    method: "POST",
    body: { estimatedHours: "2.00", materials: [{ materialId: material.payload.id, quantityG: "5000" }] },
    ...(await authorized(production)),
  });
  assert.equal(insufficient.status, 409);
  const stillScheduled = await request(`/api/v1/production/orders/${created.payload.id}`, { cookies: production });
  assert.equal(stillScheduled.payload.jobs.find((job) => job.id === jobA.id).status, "SCHEDULED");

  const started = await request(`/api/v1/production/jobs/${jobA.id}/start`, {
    method: "POST",
    body: { estimatedHours: "2.00", materials: [{ materialId: material.payload.id, quantityG: "150" }] },
    ...(await authorized(production)),
  });
  assert.equal(started.status, 201, JSON.stringify(started.payload));
  assert.equal(started.payload.status, "IN_PRODUCTION");
  assert.equal(started.payload.consumptions.length, 1);
  assert.equal(started.payload.consumptions[0].quantityG, "150.0000");

  const pause = await request(`/api/v1/production/jobs/${jobA.id}/pause`, {
    method: "POST",
    body: { notes: "Filament change" },
    ...(await authorized(production)),
  });
  assert.equal(pause.status, 201);
  assert.equal(pause.payload.consumptions.length, 1);

  const resumed = await request(`/api/v1/production/jobs/${jobA.id}/resume`, {
    method: "POST",
    body: {},
    ...(await authorized(production)),
  });
  assert.equal(resumed.status, 201);

  const finished = await request(`/api/v1/production/jobs/${jobA.id}/finish`, {
    method: "POST",
    body: { actualHours: "2.50", notes: null },
    ...(await authorized(production)),
  });
  assert.equal(finished.status, 201);
  assert.equal(finished.payload.status, "FINISHED");

  await request(`/api/v1/production/jobs/${jobB.id}/assign`, {
    method: "POST",
    body: { printerId: printer.payload.id },
    ...(await authorized(production)),
  });
  await request(`/api/v1/production/jobs/${jobB.id}/start`, {
    method: "POST",
    body: { estimatedHours: "1.00", materials: [{ materialId: material.payload.id, quantityG: "50" }] },
    ...(await authorized(production)),
  });
  await request(`/api/v1/production/jobs/${jobB.id}/finish`, {
    method: "POST",
    body: { actualHours: "1.00", notes: null },
    ...(await authorized(production)),
  });

  const rejected = await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: jobB.id, result: "REJECTED", observations: "Warping" },
    ...(await authorized(production)),
  });
  assert.equal(rejected.status, 201, JSON.stringify(rejected.payload));

  const closeBlocked = await request(`/api/v1/production/orders/${created.payload.id}/close`, {
    method: "POST",
    body: {},
    ...(await authorized(production)),
  });
  assert.equal(closeBlocked.status, 409);

  const reprint = await request(`/api/v1/production/jobs/${jobB.id}/reprint`, {
    method: "POST",
    body: {},
    ...(await authorized(production)),
  });
  assert.equal(reprint.status, 201, JSON.stringify(reprint.payload));
  assert.equal(reprint.payload.status, "PENDING");
  assert.equal(reprint.payload.replacesJobId, jobB.id);

  await request(`/api/v1/production/jobs/${reprint.payload.id}/assign`, {
    method: "POST",
    body: { printerId: printer.payload.id },
    ...(await authorized(production)),
  });
  await request(`/api/v1/production/jobs/${reprint.payload.id}/start`, {
    method: "POST",
    body: { estimatedHours: "1.00", materials: [{ materialId: material.payload.id, quantityG: "40" }] },
    ...(await authorized(production)),
  });
  await request(`/api/v1/production/jobs/${reprint.payload.id}/finish`, {
    method: "POST",
    body: { actualHours: "1.00", notes: null },
    ...(await authorized(production)),
  });

  await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: jobA.id, result: "APPROVED", observations: null },
    ...(await authorized(production)),
  });
  await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: reprint.payload.id, result: "APPROVED", observations: null },
    ...(await authorized(production)),
  });

  const closed = await request(`/api/v1/production/orders/${created.payload.id}/close`, {
    method: "POST",
    body: {},
    ...(await authorized(production)),
  });
  assert.equal(closed.status, 201, JSON.stringify(closed.payload));
  assert.equal(closed.payload.status, "CLOSED");
  assert.ok(closed.payload.lines.every((line) => line.readyForDelivery));

  const pending = await request("/api/v1/production/jobs?bucket=pending", { cookies: sales });
  assert.equal(pending.status, 200);
  const finishedBucket = await request("/api/v1/production/jobs?bucket=finished", { cookies: production });
  assert.ok(finishedBucket.payload.jobs.some((job) => job.id === jobA.id));
});

test("production concurrent starts of the same job leave only one consumption", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-race@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-race@kubo.test");

  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA race", materialType: "PLA" },
    ...(await authorized(admin.cookies)),
  });
  await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 500, purchaseCost: 100, receivedAt: "2026-02-01T00:00:00.000Z" },
    ...(await authorized(admin.cookies)),
  });
  const printer = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "RacePrinter", powerKw: "0.3" },
    ...(await authorized(admin.cookies)),
  });
  const order = await createOpenOrder(admin.cookies, sales, "RACE");
  const created = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: order.id },
    ...(await authorized(production)),
  });
  const job = created.payload.jobs[0];
  await request(`/api/v1/production/jobs/${job.id}/assign`, {
    method: "POST",
    body: { printerId: printer.payload.id },
    ...(await authorized(production)),
  });
  const authz = await authorized(production);
  const [a, b] = await Promise.all([
    request(`/api/v1/production/jobs/${job.id}/start`, {
      method: "POST",
      body: { estimatedHours: "1.00", materials: [{ materialId: material.payload.id, quantityG: "100" }] },
      ...authz,
    }),
    request(`/api/v1/production/jobs/${job.id}/start`, {
      method: "POST",
      body: { estimatedHours: "1.00", materials: [{ materialId: material.payload.id, quantityG: "100" }] },
      ...authz,
    }),
  ]);
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [201, 409]);
  const consumptions = await prisma.materialConsumption.count({ where: { productionJobId: job.id } });
  assert.equal(consumptions, 1);
});
