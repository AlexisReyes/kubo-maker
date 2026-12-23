import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_dashboard_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-dashboard@kubo.test";
const adminPassword = "administrator-password";
const origin = "http://127.0.0.1:3000";
const oldInstant = "2020-06-01T18:00:00.000Z";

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

function shiftBusinessInstant(dayOffset) {
  const [year, month, day] = businessDate().split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + dayOffset, 18, 0, 0)).toISOString();
}

function businessDate(at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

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

async function userWithPermissions(adminCookies, name, email, keys) {
  const permissions = await prisma.permission.findMany({ where: { key: { in: keys } } });
  assert.equal(permissions.length, keys.length);
  const role = await prisma.role.create({ data: { name, description: name } });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  return createRoleUser(adminCookies, name, email);
}

async function openOrder(cookies, customerId, productId, unitPrice) {
  const draft = await request("/api/v1/quotes", {
    method: "POST",
    body: {
      customerId,
      notes: null,
      validUntil: "2099-12-31",
      items: [
        {
          productId,
          description: "Pieza",
          quantity: "1",
          unitPrice,
          isCustom: false,
        },
      ],
    },
    ...(await authorized(cookies)),
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.payload));
  const sent = await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "SENT" },
    ...(await authorized(cookies)),
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  const accepted = await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "ACCEPTED" },
    ...(await authorized(cookies)),
  });
  assert.equal(accepted.status, 201, JSON.stringify(accepted.payload));
  const order = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: "Cliente Panel",
      deliveryPhone: null,
      deliveryAddress: {
        line1: "Calle 1",
        line2: null,
        city: "CDMX",
        state: "CDMX",
        postalCode: null,
        notes: null,
      },
    },
    ...(await authorized(cookies)),
  });
  assert.equal(order.status, 201, JSON.stringify(order.payload));
  return order.payload;
}

async function pay(cookies, orderId, amount, paidAt) {
  const response = await request("/api/v1/payments", {
    method: "POST",
    body: { orderId, paymentMethod: "CASH", amount, paidAt, reference: null, notes: null },
    ...(await authorized(cookies)),
  });
  assert.equal(response.status, 201, JSON.stringify(response.payload));
  return response.payload;
}

async function receiveLot(cookies, name, grams, cost, receivedAt) {
  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name, materialType: "PLA" },
    ...(await authorized(cookies)),
  });
  assert.equal(material.status, 201, JSON.stringify(material.payload));
  const lot = await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: grams, purchaseCost: cost, receivedAt },
    ...(await authorized(cookies)),
  });
  assert.equal(lot.status, 201, JSON.stringify(lot.payload));
  return material.payload;
}

before(async () => {
  storageDir = await mkdtemp(path.join(tmpdir(), "kubo-dashboard-"));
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
    "TRUNCATE TABLE operating_expenses, finished_inventory_movements, delivery_items, deliveries, printer_maintenance_schedules, payments, order_items, orders, cost_additional_items, cost_calculations, quote_items, quotes, cost_profile_additional_items, cost_profile_materials, cost_profiles, margin_overrides, cost_settings, inventory_movements, material_lots, materials, printers, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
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

test("dashboard series, expense audit, list thresholds, and permission blocks", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const production = await createRoleUser(admin.cookies, "Producción", "prod-dashboard@kubo.test");
  const ordersOnly = await userWithPermissions(admin.cookies, "Solo pedidos", "orders-dashboard@kubo.test", [
    "orders.read",
  ]);
  const paymentsRead = await userWithPermissions(admin.cookies, "Consulta pagos", "payments-dashboard@kubo.test", [
    "payments.read",
  ]);

  const anonymous = await request("/api/v1/dashboard");
  assert.equal(anonymous.status, 401);
  assert.equal((await request("/api/v1/expenses", { cookies: production })).status, 403);
  assert.equal(
    (
      await request("/api/v1/expenses", {
        method: "POST",
        body: { category: "PACKAGING", description: "Cajas", amount: "20.00", spentAt: businessDate() },
        ...(await authorized(production)),
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/api/v1/expenses", {
        method: "POST",
        body: { category: "PACKAGING", description: "Cajas", amount: "20.00", spentAt: businessDate() },
        ...(await authorized(paymentsRead)),
      })
    ).status,
    403,
  );

  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Figuras" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(category.status, 201, JSON.stringify(category.payload));
  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: "Llavero",
      sku: "LLA-001",
      salePrice: "500.00",
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(product.status, 201, JSON.stringify(product.payload));
  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: { name: "Cliente Panel", phone: "555", email: null, notes: null },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(customer.status, 201, JSON.stringify(customer.payload));

  const now = new Date();
  const day = businessDate(now);
  const partial = await openOrder(admin.cookies, customer.payload.id, product.payload.id, "500.00");
  await pay(admin.cookies, partial.id, "200.00", now.toISOString());
  const settled = await openOrder(admin.cookies, customer.payload.id, product.payload.id, "50.00");
  await pay(admin.cookies, settled.id, "50.00", oldInstant);

  await receiveLot(admin.cookies, "Bobina hoy", "1000", "80.00", now.toISOString());
  await receiveLot(admin.cookies, "Bajo", "499", "10.00", oldInstant);
  await receiveLot(admin.cookies, "Exacto", "500", "10.00", oldInstant);
  for (let index = 0; index < 11; index += 1) {
    await prisma.material.create({
      data: {
        name: `Resto ${String(index).padStart(2, "0")}`,
        materialType: "PLA",
        lots: {
          create: {
            initialWeightG: "10.0000",
            remainingWeightG: "10.0000",
            purchaseCost: "1.00",
            receivedAt: new Date(oldInstant),
          },
        },
      },
    });
  }

  const invalidExpense = await request("/api/v1/expenses", {
    method: "POST",
    body: { category: "RENT", description: "Local", amount: "20.00", spentAt: day },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(invalidExpense.status, 400);
  const invalidRange = await request("/api/v1/expenses?from=2026-12-08&to=2026-12-01", {
    cookies: admin.cookies,
  });
  assert.equal(invalidRange.status, 400);

  const created = await request("/api/v1/expenses", {
    method: "POST",
    body: { category: "PACKAGING", description: "Cajas", amount: "20.00", spentAt: day },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  assert.equal(created.payload.category, "PACKAGING");
  assert.equal(created.payload.amount, "20.00");
  const audit = await prisma.auditLog.findFirst({
    where: { action: "operating_expense.created", entityId: created.payload.id },
  });
  assert.ok(audit);

  const listed = await request(`/api/v1/expenses?from=${day}&to=${day}&limit=10`, { cookies: paymentsRead });
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));
  assert.equal(listed.payload.total, 1);
  assert.equal(listed.payload.expenses[0].description, "Cajas");
  const outside = await request("/api/v1/expenses?from=2020-01-01&to=2020-01-02", { cookies: admin.cookies });
  assert.equal(outside.status, 200);
  assert.equal(outside.payload.total, 0);

  const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
  await prisma.finishedInventoryMovement.create({
    data: {
      productId: product.payload.id,
      orderItemId: partial.items[0].id,
      movementType: "IN_QUALITY",
      quantity: "1.0000",
      userId: adminUser.id,
    },
  });

  const overdue = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Impresora vencida", powerKw: "0.35" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(overdue.status, 201, JSON.stringify(overdue.payload));
  await prisma.printer.update({
    where: { id: overdue.payload.id },
    data: { createdAt: new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000) },
  });
  const current = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Impresora al día", powerKw: "0.35" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(current.status, 201, JSON.stringify(current.payload));

  const missingDate = await request("/api/v1/costs/printers", {
    method: "POST",
    body: {
      name: "Sin fecha",
      powerKw: "0.35",
      acquisitionCost: "500.00",
      countAcquisitionAsExpense: true,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(missingDate.status, 400, JSON.stringify(missingDate.payload));

  const missingCost = await request("/api/v1/costs/printers", {
    method: "POST",
    body: {
      name: "Sin costo",
      powerKw: "0.35",
      countAcquisitionAsExpense: true,
      purchasedAt: day,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(missingCost.status, 400, JSON.stringify(missingCost.payload));

  const ignoredCost = await request("/api/v1/costs/printers", {
    method: "POST",
    body: {
      name: "Costo sin check",
      powerKw: "0.35",
      acquisitionCost: "999.00",
      countAcquisitionAsExpense: false,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(ignoredCost.status, 201, JSON.stringify(ignoredCost.payload));
  assert.equal(ignoredCost.payload.countAcquisitionAsExpense, false);
  assert.equal(ignoredCost.payload.purchasedAt, null);

  const dashboard = await request("/api/v1/dashboard", { cookies: admin.cookies });
  assert.equal(dashboard.status, 200, JSON.stringify(dashboard.payload));
  assert.equal(dashboard.payload.series.length, 7);
  assert.equal(dashboard.payload.series.at(-1).date, day);
  const point = dashboard.payload.series.find((item) => item.date === day);
  assert.deepEqual(point, { date: day, sales: "200.00", expenses: "100.00", profit: "100.00" });
  assert.deepEqual(dashboard.payload.metrics, { sales: "200.00", expenses: "100.00", profit: "100.00" });
  assert.deepEqual(dashboard.payload.series.at(-2), {
    date: dashboard.payload.series.at(-2).date,
    sales: "0.00",
    expenses: "0.00",
    profit: "0.00",
  });

  const countedPrinter = await request("/api/v1/costs/printers", {
    method: "POST",
    body: {
      name: "Impresora como gasto",
      powerKw: "0.35",
      acquisitionCost: "500.00",
      countAcquisitionAsExpense: true,
      purchasedAt: day,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(countedPrinter.status, 201, JSON.stringify(countedPrinter.payload));
  assert.equal(countedPrinter.payload.countAcquisitionAsExpense, true);
  assert.equal(countedPrinter.payload.purchasedAt, day);
  assert.equal(countedPrinter.payload.acquisitionCost, "500.00");

  const withPrinter = await request("/api/v1/dashboard", { cookies: admin.cookies });
  assert.equal(withPrinter.status, 200, JSON.stringify(withPrinter.payload));
  assert.deepEqual(withPrinter.payload.series.find((item) => item.date === day), {
    date: day,
    sales: "200.00",
    expenses: "600.00",
    profit: "-400.00",
  });
  assert.deepEqual(withPrinter.payload.metrics, { sales: "200.00", expenses: "600.00", profit: "-400.00" });
  assert.deepEqual(withPrinter.payload.series.at(-2), {
    date: withPrinter.payload.series.at(-2).date,
    sales: "0.00",
    expenses: "0.00",
    profit: "0.00",
  });

  assert.equal(dashboard.payload.pendingOrders.total, 1);
  assert.equal(dashboard.payload.pendingOrders.items.length, 1);
  assert.equal(dashboard.payload.pendingOrders.items[0].folio, partial.folio);
  assert.equal(dashboard.payload.pendingOrders.items[0].customerName, "Cliente Panel");
  assert.equal(dashboard.payload.pendingOrders.items[0].balance, "300.00");
  assert.equal(
    dashboard.payload.pendingOrders.items.some((item) => item.folio === settled.folio),
    false,
  );

  assert.equal(dashboard.payload.lowMaterials.total, 12);
  assert.equal(dashboard.payload.lowMaterials.items.length, 10);
  assert.equal(
    dashboard.payload.lowMaterials.items.every((item) => Number(item.remainingGrams) < 500),
    true,
  );
  assert.equal(
    dashboard.payload.lowMaterials.items.some((item) => item.name === "Exacto" || item.name === "Bobina hoy"),
    false,
  );

  assert.equal(dashboard.payload.lowFinished.total, 0);
  assert.deepEqual(dashboard.payload.lowFinished.items, []);

  assert.ok(dashboard.payload.maintenance.total >= 1);
  assert.ok(dashboard.payload.maintenance.items.some((item) => item.printerName === "Impresora vencida"));
  assert.equal(
    dashboard.payload.maintenance.items.some((item) => item.printerName === "Impresora al día"),
    false,
  );
  assert.equal(
    dashboard.payload.maintenance.items.every((item) => item.status === "SOON" || item.status === "OVERDUE"),
    true,
  );

  const hiddenMoney = await request("/api/v1/dashboard", { cookies: production });
  assert.equal(hiddenMoney.status, 200);
  assert.equal(hiddenMoney.payload.metrics, null);
  assert.equal(hiddenMoney.payload.series, null);
  assert.equal(hiddenMoney.payload.pendingOrders, null);
  assert.equal(JSON.stringify(hiddenMoney.payload).includes("200.00"), false);
  assert.equal(JSON.stringify(hiddenMoney.payload).includes(partial.folio), false);
  assert.ok(hiddenMoney.payload.maintenance.items.some((item) => item.printerName === "Impresora vencida"));
  assert.equal(hiddenMoney.payload.lowMaterials.total, 12);
  assert.equal(hiddenMoney.payload.lowFinished.total, 0);

  const ordersView = await request("/api/v1/dashboard", { cookies: ordersOnly });
  assert.equal(ordersView.payload.pendingOrders.items[0].folio, partial.folio);
  assert.equal(ordersView.payload.metrics, null);
  assert.equal(ordersView.payload.series, null);
  assert.equal(ordersView.payload.maintenance, null);
  assert.equal(ordersView.payload.lowMaterials, null);
  assert.equal(ordersView.payload.lowFinished, null);
  assert.equal(JSON.stringify(ordersView.payload).includes("Impresora vencida"), false);

  const paymentsView = await request("/api/v1/dashboard", { cookies: paymentsRead });
  assert.deepEqual(paymentsView.payload.metrics, { sales: "200.00", expenses: "600.00", profit: "-400.00" });
  assert.equal(paymentsView.payload.pendingOrders, null);
  assert.equal(paymentsView.payload.maintenance, null);
  assert.equal(paymentsView.payload.lowMaterials, null);
  assert.equal(paymentsView.payload.lowFinished, null);
  assert.equal(JSON.stringify(paymentsView.payload).includes(partial.folio), false);

  const month = await request("/api/v1/dashboard?days=30", { cookies: admin.cookies });
  assert.equal(month.status, 200, JSON.stringify(month.payload));
  assert.equal(month.payload.series.length, 30);
  assert.deepEqual(month.payload.metrics, { sales: "200.00", expenses: "600.00", profit: "-400.00" });
  const quarter = await request("/api/v1/dashboard?days=90", { cookies: admin.cookies });
  assert.equal(quarter.payload.series.length, 90);
  const halfYear = await request("/api/v1/dashboard?days=180", { cookies: admin.cookies });
  assert.equal(halfYear.payload.series.length, 180);
  const invalidDashboardRange = await request("/api/v1/dashboard?days=15", { cookies: admin.cookies });
  assert.equal(invalidDashboardRange.status, 400);

  const older = await openOrder(admin.cookies, customer.payload.id, product.payload.id, "10.00");
  await pay(admin.cookies, older.id, "10.00", shiftBusinessInstant(-20));
  const week = await request("/api/v1/dashboard?days=7", { cookies: admin.cookies });
  assert.deepEqual(week.payload.metrics, { sales: "200.00", expenses: "600.00", profit: "-400.00" });
  const withOlderSale = await request("/api/v1/dashboard?days=30", { cookies: admin.cookies });
  assert.deepEqual(withOlderSale.payload.metrics, { sales: "210.00", expenses: "600.00", profit: "-390.00" });
  assert.equal(withOlderSale.payload.series.length, 30);
});

test("direct completed sale counts income by paidAt and keeps unpaid balance pending", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const customer = await prisma.customer.findFirst({ where: { name: "Cliente Panel" } });
  const product = await prisma.product.findFirst({ where: { sku: "LLA-001" } });
  assert.ok(customer);
  assert.ok(product);

  const before = await request("/api/v1/dashboard?days=7", { cookies: admin.cookies });
  assert.equal(before.status, 200, JSON.stringify(before.payload));
  const paidAt = shiftBusinessInstant(-3);
  const paidDate = businessDate(new Date(paidAt));
  const created = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.id,
      status: "COMPLETED",
      items: [
        {
          productId: product.id,
          variantId: null,
          description: "Venta previa",
          quantity: "1",
          unitPrice: "80.00",
        },
      ],
      delivery: null,
      payment: {
        paymentMethod: "CASH",
        amount: "30.00",
        paidAt,
        reference: null,
        notes: null,
      },
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  assert.equal(created.payload.balance, "50.00");

  const after = await request("/api/v1/dashboard?days=7", { cookies: admin.cookies });
  assert.equal(after.status, 200, JSON.stringify(after.payload));
  const beforeSales = Number(before.payload.metrics.sales);
  const afterSales = Number(after.payload.metrics.sales);
  assert.equal((afterSales - beforeSales).toFixed(2), "30.00");
  const dayBefore = before.payload.series.find((item) => item.date === paidDate);
  const dayAfter = after.payload.series.find((item) => item.date === paidDate);
  assert.ok(dayBefore);
  assert.ok(dayAfter);
  assert.equal((Number(dayAfter.sales) - Number(dayBefore.sales)).toFixed(2), "30.00");
  assert.equal(
    after.payload.pendingOrders.items.some((item) => item.folio === created.payload.folio && item.balance === "50.00"),
    true,
  );
});
