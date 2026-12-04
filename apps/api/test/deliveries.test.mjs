import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_delivery_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-delivery@kubo.test";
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
process.env.KUBO_STORAGE_DIR = "/tmp/kubo-delivery-test-storage";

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
          quantity: "2",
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

async function runJob(productionCookies, jobId, printerId, materialId, grams) {
  const assigned = await request(`/api/v1/production/jobs/${jobId}/assign`, {
    method: "POST",
    body: { printerId },
    ...(await authorized(productionCookies)),
  });
  assert.equal(assigned.status, 201, JSON.stringify(assigned.payload));
  const started = await request(`/api/v1/production/jobs/${jobId}/start`, {
    method: "POST",
    body: { estimatedHours: "1.00", materials: [{ materialId, quantityG: grams }] },
    ...(await authorized(productionCookies)),
  });
  assert.equal(started.status, 201, JSON.stringify(started.payload));
  const finished = await request(`/api/v1/production/jobs/${jobId}/finish`, {
    method: "POST",
    body: { actualHours: "1.00", notes: null },
    ...(await authorized(productionCookies)),
  });
  assert.equal(finished.status, 201, JSON.stringify(finished.payload));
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
    "TRUNCATE TABLE delivery_items, deliveries, finished_inventory_movements, quality_checks, material_consumptions, production_job_events, production_jobs, production_orders, payments, order_items, orders, cost_additional_items, cost_calculations, quote_items, quotes, cost_profile_additional_items, cost_profile_materials, cost_profiles, margin_overrides, cost_settings, inventory_movements, material_lots, materials, printers, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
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

test("approval stocks the line once, rejection cannot ship, and an unpaid order can", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-delivery@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-delivery@kubo.test");

  assert.equal((await request("/api/v1/finished-inventory", { cookies: production })).status, 200);
  assert.equal((await request("/api/v1/deliveries/ready", { cookies: production })).status, 200);
  assert.equal(
    (
      await request("/api/v1/deliveries", {
        method: "POST",
        body: { orderId: "00000000-0000-4000-8000-000000000001", deliveryType: "LOCAL", notes: null, items: [] },
        ...(await authorized(production)),
      })
    ).status,
    403,
  );

  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA entrega", materialType: "PLA" },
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
    body: { name: "Entrega", powerKw: "0.35" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(printer.status, 201, JSON.stringify(printer.payload));

  const order = await createOpenOrder(admin.cookies, sales, "DEL");
  const produced = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: order.id },
    ...(await authorized(production)),
  });
  assert.equal(produced.status, 201, JSON.stringify(produced.payload));
  const jobA = produced.payload.jobs[0];
  const jobB = produced.payload.jobs[1];
  await runJob(production, jobA.id, printer.payload.id, material.payload.id, "80");
  await runJob(production, jobB.id, printer.payload.id, material.payload.id, "40");

  const rejected = await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: jobB.id, result: "REJECTED", observations: "Warp" },
    ...(await authorized(production)),
  });
  assert.equal(rejected.status, 201, JSON.stringify(rejected.payload));
  const blocked = await request("/api/v1/deliveries", {
    method: "POST",
    body: {
      orderId: order.id,
      deliveryType: "LOCAL",
      notes: null,
      items: [{ orderItemId: jobB.orderItemId, quantity: jobB.orderItemQuantity }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.payload.code, "not_deliverable");
  assert.equal(await prisma.delivery.count(), 0);
  assert.equal(await prisma.finishedInventoryMovement.count({ where: { orderItemId: jobB.orderItemId } }), 0);

  const approved = await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: jobA.id, result: "APPROVED", observations: null },
    ...(await authorized(production)),
  });
  assert.equal(approved.status, 201, JSON.stringify(approved.payload));
  const stock = await request("/api/v1/finished-inventory", { cookies: sales });
  assert.equal(stock.status, 200);
  assert.equal(stock.payload.positions.length, 1);
  assert.equal(stock.payload.positions[0].scope, "reserved");
  assert.equal(stock.payload.positions[0].onHand, jobA.orderItemQuantity);
  assert.equal(stock.payload.positions[0].orderItemId, jobA.orderItemId);

  const openOrder = await request(`/api/v1/orders/${order.id}`, { cookies: sales });
  assert.equal(openOrder.payload.paymentCoverage, "UNPAID");
  assert.notEqual(openOrder.payload.balance, "0.00");
  const delivered = await request("/api/v1/deliveries", {
    method: "POST",
    body: {
      orderId: order.id,
      deliveryType: "OWN_COURIER",
      notes: null,
      items: [{ orderItemId: jobA.orderItemId, quantity: jobA.orderItemQuantity }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(delivered.status, 201, JSON.stringify(delivered.payload));
  assert.equal(delivered.payload.status, "DELIVERED");
  assert.equal(delivered.payload.deliveryType, "OWN_COURIER");
  assert.equal(delivered.payload.items[0].quantity, jobA.orderItemQuantity);
  assert.equal((await request("/api/v1/finished-inventory", { cookies: sales })).payload.positions.length, 0);

  const again = await request("/api/v1/deliveries", {
    method: "POST",
    body: {
      orderId: order.id,
      deliveryType: "LOCAL",
      notes: null,
      items: [{ orderItemId: jobA.orderItemId, quantity: "1.0000" }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(again.status, 409);
  assert.equal(again.payload.code, "exceeds_ordered");
  assert.equal(await prisma.delivery.count(), 1);

  const other = await createOpenOrder(admin.cookies, sales, "OTHER");
  const stolen = await request("/api/v1/deliveries", {
    method: "POST",
    body: {
      orderId: other.id,
      deliveryType: "LOCAL",
      notes: null,
      items: [{ orderItemId: other.items[0].id, quantity: other.items[0].quantity }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(stolen.status, 409);
  assert.equal(stolen.payload.code, "finished_unavailable");
  assert.equal(await prisma.finishedInventoryMovement.count({ where: { movementType: "OUT_DELIVERY" } }), 1);

  const history = await request("/api/v1/finished-inventory/movements", { cookies: production });
  assert.equal(history.status, 200);
  assert.equal(history.payload.movements.length, 2);
  const audit = await prisma.auditLog.findFirst({ where: { action: "delivery.created" } });
  assert.equal(JSON.stringify(audit.newData).includes("password"), false);
});

test("two deliveries of the same reserved quantity leave a single shipment", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-race-delivery@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-race-delivery@kubo.test");
  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA race entrega", materialType: "PLA" },
    ...(await authorized(admin.cookies)),
  });
  await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 500, purchaseCost: 100, receivedAt: "2026-02-01T00:00:00.000Z" },
    ...(await authorized(admin.cookies)),
  });
  const printer = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Race entrega", powerKw: "0.3" },
    ...(await authorized(admin.cookies)),
  });
  const order = await createOpenOrder(admin.cookies, sales, "RACE");
  const produced = await request("/api/v1/production/orders", {
    method: "POST",
    body: { orderId: order.id },
    ...(await authorized(production)),
  });
  const job = produced.payload.jobs[0];
  await runJob(production, job.id, printer.payload.id, material.payload.id, "30");
  const approved = await request("/api/v1/quality/checks", {
    method: "POST",
    body: { productionJobId: job.id, result: "APPROVED", observations: null },
    ...(await authorized(production)),
  });
  assert.equal(approved.status, 201, JSON.stringify(approved.payload));
  const authz = await authorized(sales);
  const body = {
    orderId: order.id,
    deliveryType: "LOCAL",
    notes: null,
    items: [{ orderItemId: job.orderItemId, quantity: job.orderItemQuantity }],
  };
  const [first, second] = await Promise.all([
    request("/api/v1/deliveries", { method: "POST", body, ...authz }),
    request("/api/v1/deliveries", { method: "POST", body, ...authz }),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  assert.equal(await prisma.delivery.count({ where: { orderId: order.id } }), 1);
  const onHand = await prisma.finishedInventoryMovement.findMany({ where: { orderItemId: job.orderItemId } });
  const inbound = onHand.filter((row) => row.movementType === "IN_QUALITY").length;
  const outbound = onHand.filter((row) => row.movementType === "OUT_DELIVERY").length;
  assert.equal(inbound, 1);
  assert.equal(outbound, 1);
});
