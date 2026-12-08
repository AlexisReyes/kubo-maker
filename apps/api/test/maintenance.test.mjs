import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_maintenance_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-maintenance@kubo.test";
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
process.env.KUBO_STORAGE_DIR = "/tmp/kubo-maintenance-test-storage";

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
      ],
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.payload));
  const sent = await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "SENT" },
    ...(await authorized(salesCookies)),
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  const accepted = await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "ACCEPTED" },
    ...(await authorized(salesCookies)),
  });
  assert.equal(accepted.status, 201, JSON.stringify(accepted.payload));
  const order = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: customer.payload.name,
      deliveryPhone: null,
      deliveryAddress: {
        line1: "Calle 1",
        line2: null,
        city: "CDMX",
        state: "CDMX",
        postalCode: "01000",
        notes: null,
      },
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(order.status, 201, JSON.stringify(order.payload));
  return order.payload;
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
    "TRUNCATE TABLE quality_checks, material_consumptions, production_job_events, production_jobs, production_orders, printer_maintenance_schedules, payments, order_items, orders, cost_additional_items, cost_calculations, quote_items, quotes, cost_profile_additional_items, cost_profile_materials, cost_profiles, margin_overrides, cost_settings, inventory_movements, material_lots, materials, printers, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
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

test("printer maintenance schedules order by due date, track rolls, and reset on complete", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-maintenance@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-maintenance@kubo.test");

  assert.equal((await request("/api/v1/maintenance")).status, 401);
  assert.equal((await request("/api/v1/maintenance", { cookies: sales })).status, 200);

  const olderPrinter = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Antigua", powerKw: "0.3" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(olderPrinter.status, 201, JSON.stringify(olderPrinter.payload));
  const newerPrinter = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Nueva", powerKw: "0.3" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(newerPrinter.status, 201, JSON.stringify(newerPrinter.payload));

  await prisma.printer.update({
    where: { id: olderPrinter.payload.id },
    data: { createdAt: new Date("2025-01-01T00:00:00.000Z") },
  });
  await prisma.printer.update({
    where: { id: newerPrinter.payload.id },
    data: { createdAt: new Date("2026-12-01T00:00:00.000Z") },
  });

  const listed = await request("/api/v1/maintenance?status=ALL&limit=100", { cookies: production });
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));
  assert.equal(listed.payload.schedules.length, 14);
  assert.equal(listed.payload.total, 14);
  assert.ok(listed.payload.reminders.overdue >= 1);
  const dueDates = listed.payload.schedules
    .map((item) => item.dueAt)
    .filter(Boolean)
    .map((value) => Date.parse(`${value}T00:00:00.000Z`));
  for (let index = 1; index < dueDates.length; index += 1) {
    assert.ok(dueDates[index] >= dueDates[index - 1]);
  }

  const defaultSoon = await request("/api/v1/maintenance", { cookies: production });
  assert.equal(defaultSoon.status, 200);
  assert.ok(defaultSoon.payload.schedules.every((item) => item.status === "SOON"));

  await request(`/api/v1/costs/printers/${olderPrinter.payload.id}/active`, {
    method: "PATCH",
    body: { isActive: false },
    ...(await authorized(admin.cookies)),
  });
  const withoutInactive = await request("/api/v1/maintenance?status=ALL&limit=100", { cookies: production });
  assert.equal(withoutInactive.status, 200);
  assert.equal(withoutInactive.payload.schedules.length, 7);
  assert.ok(withoutInactive.payload.schedules.every((item) => item.printerId === newerPrinter.payload.id));
  await request(`/api/v1/costs/printers/${olderPrinter.payload.id}/active`, {
    method: "PATCH",
    body: { isActive: true },
    ...(await authorized(admin.cookies)),
  });

  const pla = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA mantenimiento", materialType: "PLA" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(pla.status, 201, JSON.stringify(pla.payload));
  await request(`/api/v1/materials/${pla.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 10000, purchaseCost: 1000, receivedAt: "2026-01-01T00:00:00.000Z" },
    ...(await authorized(admin.cookies)),
  });
  const fiber = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA-CF mantenimiento", materialType: "PLA-CF" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(fiber.status, 201, JSON.stringify(fiber.payload));
  await request(`/api/v1/materials/${fiber.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 5000, purchaseCost: 800, receivedAt: "2026-01-01T00:00:00.000Z" },
    ...(await authorized(admin.cookies)),
  });

  const orderA = await createOpenOrder(admin.cookies, sales, "M1");
  const productionOrderA = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: orderA.id },
    ...(await authorized(production)),
  });
  assert.equal(productionOrderA.status, 201, JSON.stringify(productionOrderA.payload));
  const jobA = productionOrderA.payload.jobs[0];
  await request(`/api/v1/production/jobs/${jobA.id}/assign`, {
    method: "POST",
    body: { printerId: newerPrinter.payload.id },
    ...(await authorized(production)),
  });
  const startedA = await request(`/api/v1/production/jobs/${jobA.id}/start`, {
    method: "POST",
    body: { estimatedHours: "4.00", materials: [{ materialId: pla.payload.id, quantityG: "5000" }] },
    ...(await authorized(production)),
  });
  assert.equal(startedA.status, 201, JSON.stringify(startedA.payload));

  const afterPla = await request("/api/v1/maintenance?status=OVERDUE&limit=100", { cookies: production });
  assert.equal(afterPla.status, 200);
  const nozzleOverdue = afterPla.payload.schedules.find(
    (item) => item.printerId === newerPrinter.payload.id && item.kind === "NOZZLE",
  );
  const extruderOverdue = afterPla.payload.schedules.find(
    (item) => item.printerId === newerPrinter.payload.id && item.kind === "EXTRUDER_GEAR",
  );
  assert.equal(nozzleOverdue.status, "OVERDUE");
  assert.equal(extruderOverdue.status, "OVERDUE");

  const deniedComplete = await request(`/api/v1/maintenance/${nozzleOverdue.id}/complete`, {
    method: "POST",
    ...(await authorized(sales)),
  });
  assert.equal(deniedComplete.status, 403);

  await request(`/api/v1/costs/printers/${newerPrinter.payload.id}/active`, {
    method: "PATCH",
    body: { isActive: false },
    ...(await authorized(admin.cookies)),
  });
  const inactiveComplete = await request(`/api/v1/maintenance/${nozzleOverdue.id}/complete`, {
    method: "POST",
    ...(await authorized(production)),
  });
  assert.equal(inactiveComplete.status, 409);
  assert.equal(inactiveComplete.payload.code, "printer_inactive");
  await request(`/api/v1/costs/printers/${newerPrinter.payload.id}/active`, {
    method: "PATCH",
    body: { isActive: true },
    ...(await authorized(admin.cookies)),
  });

  const completed = await request(`/api/v1/maintenance/${nozzleOverdue.id}/complete`, {
    method: "POST",
    ...(await authorized(production)),
  });
  assert.equal(completed.status, 201, JSON.stringify(completed.payload));
  assert.equal(completed.payload.status, "SCHEDULED");
  assert.equal(completed.payload.usedNormalRolls, 0);

  const afterComplete = await request("/api/v1/maintenance?status=ALL&limit=100", { cookies: production });
  const nozzleReset = afterComplete.payload.schedules.find((item) => item.id === nozzleOverdue.id);
  assert.equal(nozzleReset.status, "SCHEDULED");
  assert.equal(nozzleReset.usedNormalRolls, 0);

  const orderB = await createOpenOrder(admin.cookies, sales, "M2");
  const productionOrderB = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: orderB.id },
    ...(await authorized(production)),
  });
  assert.equal(productionOrderB.status, 201, JSON.stringify(productionOrderB.payload));
  const jobB = productionOrderB.payload.jobs[0];
  await request(`/api/v1/production/jobs/${jobB.id}/assign`, {
    method: "POST",
    body: { printerId: newerPrinter.payload.id },
    ...(await authorized(production)),
  });
  const startedB = await request(`/api/v1/production/jobs/${jobB.id}/start`, {
    method: "POST",
    body: { estimatedHours: "2.00", materials: [{ materialId: fiber.payload.id, quantityG: "2000" }] },
    ...(await authorized(production)),
  });
  assert.equal(startedB.status, 201, JSON.stringify(startedB.payload));

  const afterFiber = await request("/api/v1/maintenance?status=OVERDUE&limit=100", { cookies: production });
  const nozzleFiber = afterFiber.payload.schedules.find((item) => item.id === nozzleOverdue.id);
  const extruderFiber = afterFiber.payload.schedules.find(
    (item) => item.printerId === newerPrinter.payload.id && item.kind === "EXTRUDER_GEAR",
  );
  assert.equal(nozzleFiber.status, "OVERDUE");
  assert.equal(extruderFiber.status, "OVERDUE");
  assert.ok(nozzleFiber.usedFiberRolls >= 2);
});
