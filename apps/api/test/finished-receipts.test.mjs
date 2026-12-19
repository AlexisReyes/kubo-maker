import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_finished_receipt_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-receipt@kubo.test";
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
process.env.KUBO_STORAGE_DIR = "/tmp/kubo-finished-receipt-test-storage";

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

async function stockedProduct(adminCookies, suffix, { productType = "STANDARD", grams = 500 } = {}) {
  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: `Cat ${suffix}` },
    ...(await authorized(adminCookies)),
  });
  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: `Prod ${suffix}`,
      sku: `SKU-${suffix}`,
      salePrice: "100.00",
      productType,
    },
    ...(await authorized(adminCookies)),
  });
  assert.equal(product.status, 201, JSON.stringify(product.payload));
  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: `PLA ${suffix}`, materialType: "PLA" },
    ...(await authorized(adminCookies)),
  });
  const lot = await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: grams, purchaseCost: 100, receivedAt: "2026-02-01T00:00:00.000Z" },
    ...(await authorized(adminCookies)),
  });
  assert.equal(lot.status, 201, JSON.stringify(lot.payload));
  return { product: product.payload, material: material.payload, lot: lot.payload.lot };
}

async function saveProfile(adminCookies, productId, materialId, weightG) {
  const printer = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: `Printer ${productId.slice(0, 8)}`, powerKw: "0.3" },
    ...(await authorized(adminCookies)),
  });
  const settings = await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: 2.5,
      laborRateHour: 80,
      globalWastePercentage: 0,
      defaultMargin: 40,
      roundingMode: "INTEGER",
    },
    ...(await authorized(adminCookies)),
  });
  assert.equal(settings.status, 201, JSON.stringify(settings.payload));
  const priced = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      productId,
      printerId: printer.payload.id,
      printHours: 1,
      laborHours: 0.2,
      materials: [{ materialId, weightG }],
      additionalItems: [],
    },
    ...(await authorized(adminCookies)),
  });
  assert.equal(priced.status, 201, JSON.stringify(priced.payload));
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

test("a manual receipt stocks free inventory, consumes FIFO grams, and can ship from catalog stock", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-receipt@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-receipt@kubo.test");
  const catalog = await stockedProduct(admin.cookies, "FREE", { grams: 100 });
  await saveProfile(admin.cookies, catalog.product.id, catalog.material.id, 10);

  const denied = await request("/api/v1/finished-inventory/receipts", {
    method: "POST",
    body: { productId: catalog.product.id, quantity: "2" },
    ...(await authorized(sales)),
  });
  assert.equal(denied.status, 403);

  const received = await request("/api/v1/finished-inventory/receipts", {
    method: "POST",
    body: { productId: catalog.product.id, quantity: "2", notes: "Lote de mostrador" },
    ...(await authorized(production)),
  });
  assert.equal(received.status, 201, JSON.stringify(received.payload));
  assert.equal(received.payload.movement.movementType, "IN_MANUAL");
  assert.equal(received.payload.movement.quantity, "2.0000");
  assert.equal(received.payload.consumption[0].quantityG, "20.0000");

  const stock = await request("/api/v1/finished-inventory", { cookies: sales });
  assert.equal(stock.status, 200);
  const free = stock.payload.positions.find((position) => position.productId === catalog.product.id && position.scope === "free");
  assert.equal(free.onHand, "2.0000");

  const lot = await prisma.materialLot.findUniqueOrThrow({ where: { id: catalog.lot.id } });
  assert.equal(lot.remainingWeightG.toFixed(4), "80.0000");
  const consumption = await prisma.inventoryMovement.findFirst({
    where: { referenceType: "finished_receipt", referenceId: received.payload.movement.id },
  });
  assert.equal(consumption.quantityG.toFixed(4), "20.0000");
  const audit = await prisma.auditLog.findFirst({ where: { action: "finished_inventory.manual_received" } });
  assert.ok(audit);

  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: { name: "Cliente libre", phone: null, email: null, notes: null },
    ...(await authorized(sales)),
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
          productId: catalog.product.id,
          description: catalog.product.name,
          quantity: "1",
          unitPrice: "100.00",
          isCustom: false,
          discount: { type: null, value: null },
        },
      ],
    },
    ...(await authorized(sales)),
  });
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
  const converted = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: customer.payload.name,
      deliveryPhone: null,
      deliveryAddress: { line1: "Calle 1", line2: null, city: "CDMX", state: "CDMX", postalCode: "01000", notes: null },
    },
    ...(await authorized(sales)),
  });
  assert.equal(converted.status, 201, JSON.stringify(converted.payload));
  const delivered = await request("/api/v1/deliveries", {
    method: "POST",
    body: {
      orderId: converted.payload.id,
      deliveryType: "LOCAL",
      notes: null,
      items: [{ orderItemId: converted.payload.items[0].id, quantity: "1" }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(delivered.status, 201, JSON.stringify(delivered.payload));
  const afterShip = await request("/api/v1/finished-inventory", { cookies: sales });
  const remaining = afterShip.payload.positions.find(
    (position) => position.productId === catalog.product.id && position.scope === "free",
  );
  assert.equal(remaining.onHand, "1.0000");
});

test("custom products, missing profiles, and short material leave stock unchanged", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  const production = await createRoleUser(admin.cookies, "Producción", "prod-receipt-block@kubo.test");
  const custom = await stockedProduct(admin.cookies, "CUSTOM", { productType: "CUSTOM" });
  await saveProfile(admin.cookies, custom.product.id, custom.material.id, 10);
  const customReceipt = await request("/api/v1/finished-inventory/receipts", {
    method: "POST",
    body: { productId: custom.product.id, quantity: "1" },
    ...(await authorized(production)),
  });
  assert.equal(customReceipt.status, 409);
  assert.equal(customReceipt.payload.code, "not_stockable");

  const bare = await stockedProduct(admin.cookies, "BARE");
  const missing = await request("/api/v1/finished-inventory/receipts", {
    method: "POST",
    body: { productId: bare.product.id, quantity: "1" },
    ...(await authorized(production)),
  });
  assert.equal(missing.status, 409);
  assert.equal(missing.payload.code, "cost_profile_required");

  const short = await stockedProduct(admin.cookies, "SHORT", { grams: 100 });
  await saveProfile(admin.cookies, short.product.id, short.material.id, 10);
  await prisma.materialLot.update({ where: { id: short.lot.id }, data: { remainingWeightG: "5.0000" } });
  const beforeLot = await prisma.materialLot.findUniqueOrThrow({ where: { id: short.lot.id } });
  const insufficient = await request("/api/v1/finished-inventory/receipts", {
    method: "POST",
    body: { productId: short.product.id, quantity: "1" },
    ...(await authorized(production)),
  });
  assert.equal(insufficient.status, 409);
  assert.equal(insufficient.payload.code, "insufficient_stock");
  const afterLot = await prisma.materialLot.findUniqueOrThrow({ where: { id: short.lot.id } });
  assert.equal(afterLot.remainingWeightG.toFixed(4), beforeLot.remainingWeightG.toFixed(4));
  assert.equal(await prisma.finishedInventoryMovement.count({ where: { productId: short.product.id } }), 0);
});

test("a variant receipt consumes the variant profile instead of the product profile", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  const production = await createRoleUser(admin.cookies, "Producción", "prod-receipt-variant@kubo.test");
  const catalog = await stockedProduct(admin.cookies, "VARIANT", { grams: 100 });
  await saveProfile(admin.cookies, catalog.product.id, catalog.material.id, 10);
  const variant = await request(`/api/v1/products/${catalog.product.id}/variants`, {
    method: "POST",
    body: { name: "Rojo", sku: "SKU-VARIANT-R" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(variant.status, 201, JSON.stringify(variant.payload));
  const printers = await request("/api/v1/costs/printers", { cookies: admin.cookies });
  const printerId = printers.payload.printers[0].id;
  const priced = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      variantId: variant.payload.id,
      printerId,
      printHours: 1,
      laborHours: 0.2,
      materials: [{ materialId: catalog.material.id, weightG: 4 }],
      additionalItems: [],
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(priced.status, 201, JSON.stringify(priced.payload));

  const received = await request("/api/v1/finished-inventory/receipts", {
    method: "POST",
    body: { productId: catalog.product.id, variantId: variant.payload.id, quantity: "2" },
    ...(await authorized(production)),
  });
  assert.equal(received.status, 201, JSON.stringify(received.payload));
  assert.equal(received.payload.movement.variantId, variant.payload.id);
  assert.equal(received.payload.consumption[0].quantityG, "8.0000");
  const lot = await prisma.materialLot.findUniqueOrThrow({ where: { id: catalog.lot.id } });
  assert.equal(lot.remainingWeightG.toFixed(4), "92.0000");
});
