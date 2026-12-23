import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_commerce_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-commerce@kubo.test";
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

async function request(pathName, { method = "GET", body, cookies = "", csrf = "", requestOrigin = origin, raw = false } = {}) {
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
  if (raw) {
    return {
      status: response.status,
      payload: Buffer.from(await response.arrayBuffer()),
      headers: response.headers,
      setCookie: response.headers.getSetCookie(),
    };
  }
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
  storageDir = await mkdtemp(path.join(tmpdir(), "kubo-commerce-"));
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
    "TRUNCATE TABLE payments, order_items, orders, cost_additional_items, cost_calculations, quote_items, quotes, cost_profile_additional_items, cost_profile_materials, cost_profiles, margin_overrides, cost_settings, inventory_movements, material_lots, materials, printers, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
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

test("quotes, PDF, conversion, payments, history, and permissions", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-commerce@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-commerce@kubo.test");

  assert.equal((await request("/api/v1/quotes", { cookies: production })).status, 403);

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
      salePrice: "120.00",
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(product.status, 201, JSON.stringify(product.payload));
  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: { name: "Cliente Comercial", phone: "555", email: null, notes: null },
    ...(await authorized(sales)),
  });
  assert.equal(customer.status, 201, JSON.stringify(customer.payload));

  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA comercio", materialType: "PLA" },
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
    body: { name: "X1", powerKw: "0.35", maintenanceCostPerHour: "5", acquisitionCost: "10000", residualValue: "1000", usefulLifeHours: "5000" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(printer.status, 201, JSON.stringify(printer.payload));
  const settings = await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: "2.5",
      laborRateHour: "80",
      globalWastePercentage: "5",
      defaultMargin: "40",
      roundingMode: "INTEGER",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(settings.status, 201, JSON.stringify(settings.payload));

  const draftDenied = await request("/api/v1/quotes", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      notes: null,
      validUntil: "2099-12-31",
      discount: { type: "PERCENT", value: "10" },
      items: [
        {
          productId: product.payload.id,
          description: "Llavero",
          quantity: "1",
          unitPrice: "120.00",
          isCustom: false,
          discount: { type: null, value: null },
        },
      ],
    },
    ...(await authorized(production)),
  });
  assert.equal(draftDenied.status, 403);

  const draft = await request("/api/v1/quotes", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      notes: "Primera cotización",
      validUntil: "2099-12-31",
      discount: { type: "FIXED", value: "10.00", reason: "Cliente frecuente" },
      items: [
        {
          productId: product.payload.id,
          description: "Llavero catálogo",
          quantity: "2",
          unitPrice: "120.00",
          isCustom: false,
          discount: { type: "PERCENT", value: "10", reason: "Promo" },
        },
        {
          description: "Pieza personalizada",
          quantity: "1",
          unitPrice: "200.00",
          isCustom: true,
          discount: { type: null, value: null },
          costInput: {
            printerId: printer.payload.id,
            printHours: "2",
            laborHours: "0.5",
            materials: [{ materialId: material.payload.id, weightG: "50" }],
            additionalItems: [{ description: "Acabado", amount: "20.00" }],
            saveProfile: false,
          },
        },
      ],
    },
    ...(await authorized(sales)),
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.payload));
  assert.equal(draft.payload.folio, "COT-000001");
  assert.equal(draft.payload.status, "DRAFT");
  assert.equal(draft.payload.subtotal, "416.00");
  assert.equal(draft.payload.discountAmount, "10.00");
  assert.equal(draft.payload.total, "406.00");

  const sent = await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "SENT" },
    ...(await authorized(sales)),
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.payload));
  assert.equal(sent.payload.status, "SENT");
  assert.ok(sent.payload.pdfStorageKey);

  const pdf = await request(`/api/v1/quotes/${draft.payload.id}/pdf`, { cookies: sales, raw: true });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.equal(pdf.payload.subarray(0, 4).toString(), "%PDF");
  const stored = await readFile(path.join(storageDir, sent.payload.pdfStorageKey));
  assert.equal(stored.subarray(0, 4).toString(), "%PDF");

  const linked = await prisma.costCalculation.count({
    where: { quoteItemId: { in: draft.payload.items.map((item) => item.id) } },
  });
  assert.equal(linked, 1);

  await request(`/api/v1/products/${product.payload.id}`, {
    method: "PATCH",
    body: { salePrice: "999.00" },
    ...(await authorized(admin.cookies)),
  });
  const afterPriceChange = await request(`/api/v1/quotes/${draft.payload.id}`, { cookies: sales });
  assert.equal(afterPriceChange.status, 200);
  assert.equal(afterPriceChange.payload.items[0].unitPrice, "120.00");
  assert.equal(afterPriceChange.payload.total, "406.00");

  const accepted = await request(`/api/v1/quotes/${draft.payload.id}/status`, {
    method: "POST",
    body: { status: "ACCEPTED" },
    ...(await authorized(sales)),
  });
  assert.equal(accepted.status, 201, JSON.stringify(accepted.payload));

  const order = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: "Cliente Comercial",
      deliveryPhone: "555",
      deliveryAddress: {
        line1: "Calle 1",
        line2: null,
        city: "CDMX",
        state: "CDMX",
        postalCode: "01000",
        notes: null,
      },
    },
    ...(await authorized(sales)),
  });
  assert.equal(order.status, 201, JSON.stringify(order.payload));
  assert.equal(order.payload.folio, "PED-000001");
  assert.equal(order.payload.status, "OPEN");
  assert.equal(order.payload.balance, "406.00");
  assert.equal(order.payload.paymentCoverage, "UNPAID");
  assert.equal(order.payload.deliveryAddress.line1, "Calle 1");

  const secondConvert = await request(`/api/v1/quotes/${draft.payload.id}/convert`, {
    method: "POST",
    body: {
      deliveryName: "Otro",
      deliveryPhone: null,
      deliveryAddress: { line1: "X", line2: null, city: "Y", state: "Z", postalCode: null, notes: null },
    },
    ...(await authorized(sales)),
  });
  assert.equal(secondConvert.status, 409);

  const cash = await request("/api/v1/payments", {
    method: "POST",
    body: {
      orderId: order.payload.id,
      paymentMethod: "CASH",
      amount: "200.00",
      paidAt: "2026-12-03T18:00:00.000Z",
      reference: null,
      notes: "Anticipo",
    },
    ...(await authorized(sales)),
  });
  assert.equal(cash.status, 201, JSON.stringify(cash.payload));
  assert.equal(cash.payload.order.balance, "206.00");
  assert.equal(cash.payload.order.paymentCoverage, "PARTIAL");

  const card = await request("/api/v1/payments", {
    method: "POST",
    body: {
      orderId: order.payload.id,
      paymentMethod: "CARD",
      amount: "206.00",
      paidAt: "2026-12-03T19:00:00.000Z",
      reference: "VISA-1",
      notes: null,
    },
    ...(await authorized(sales)),
  });
  assert.equal(card.status, 201, JSON.stringify(card.payload));
  assert.equal(card.payload.order.balance, "0.00");
  assert.equal(card.payload.order.paymentCoverage, "PAID");

  const overpay = await request("/api/v1/payments", {
    method: "POST",
    body: {
      orderId: order.payload.id,
      paymentMethod: "BANK_TRANSFER",
      amount: "1.00",
      paidAt: "2026-12-03T20:00:00.000Z",
      reference: null,
      notes: null,
    },
    ...(await authorized(sales)),
  });
  assert.equal(overpay.status, 400);

  const history = await request(`/api/v1/customers/${customer.payload.id}/history`, { cookies: sales });
  assert.equal(history.status, 200);
  assert.equal(history.payload.quotes.length, 1);
  assert.equal(history.payload.orders.length, 1);
  assert.equal(history.payload.quotes[0].folio, "COT-000001");
  assert.equal(history.payload.orders[0].folio, "PED-000001");

  await assert.rejects(
    () => prisma.payment.update({ where: { id: cash.payload.payment.id }, data: { amount: 1 } }),
    /immutable/,
  );

  const [first, second] = await Promise.all([
    request("/api/v1/quotes", {
      method: "POST",
      body: {
        customerId: customer.payload.id,
        notes: null,
        validUntil: "2099-12-31",
        discount: { type: null, value: null },
        items: [
          {
            productId: product.payload.id,
            description: "A",
            quantity: "1",
            unitPrice: "10.00",
            isCustom: false,
            discount: { type: null, value: null },
          },
        ],
      },
      ...(await authorized(sales)),
    }),
    request("/api/v1/quotes", {
      method: "POST",
      body: {
        customerId: customer.payload.id,
        notes: null,
        validUntil: "2099-12-31",
        discount: { type: null, value: null },
        items: [
          {
            productId: product.payload.id,
            description: "B",
            quantity: "1",
            unitPrice: "10.00",
            isCustom: false,
            discount: { type: null, value: null },
          },
        ],
      },
      ...(await authorized(admin.cookies)),
    }),
  ]);
  assert.equal(first.status, 201, JSON.stringify(first.payload));
  assert.equal(second.status, 201, JSON.stringify(second.payload));
  const folios = [first.payload.folio, second.payload.folio].sort();
  assert.deepEqual(folios, ["COT-000002", "COT-000003"]);
});

function directItem(productId, unitPrice = "80.00") {
  return {
    productId,
    variantId: null,
    description: "Llavero mostrador",
    quantity: "1",
    unitPrice,
  };
}

function directDelivery() {
  return {
    deliveryName: "Cliente Directo",
    deliveryPhone: "555",
    deliveryAddress: {
      line1: "Calle 2",
      line2: null,
      city: "CDMX",
      state: "CDMX",
      postalCode: "01000",
      notes: null,
    },
  };
}

function directPayment(method, amount, paidAt = "2026-11-02T18:00:00.000Z") {
  return {
    paymentMethod: method,
    amount,
    paidAt,
    reference: method === "CASH" ? null : `${method}-1`,
    notes: null,
  };
}

test("direct orders without a quote", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await signIn("sales-commerce@kubo.test", "role-password");
  assert.equal(sales.status, 200);
  const production = await signIn("prod-commerce@kubo.test", "role-password");
  assert.equal(production.status, 200);

  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: { name: "Cliente Directo", phone: "555", email: null, notes: null },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(customer.status, 201, JSON.stringify(customer.payload));
  const product = await prisma.product.findFirst({ where: { sku: "LLA-001" } });
  assert.ok(product);

  for (const method of ["CASH", "BANK_TRANSFER", "CARD"]) {
    const created = await request("/api/v1/orders", {
      method: "POST",
      body: {
        customerId: customer.payload.id,
        status: "COMPLETED",
        items: [directItem(product.id)],
        delivery: null,
        payment: directPayment(method, "80.00"),
      },
      ...(await authorized(sales.cookies)),
    });
    assert.equal(created.status, 201, JSON.stringify(created.payload));
    assert.match(created.payload.folio, /^PED-/);
    assert.equal(created.payload.quoteId, null);
    assert.equal(created.payload.status, "COMPLETED");
    assert.equal(created.payload.deliveryAddress, null);
    assert.equal(created.payload.deliveryName, "Cliente Directo");
    assert.equal(created.payload.balance, "0.00");
    assert.equal(created.payload.payments[0].paymentMethod, method);
    const audit = await prisma.auditLog.findFirst({
      where: { action: "order.direct_created", entityId: created.payload.id },
    });
    assert.ok(audit);
  }

  const partial = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "COMPLETED",
      items: [directItem(product.id, "100.00")],
      delivery: null,
      payment: directPayment("CASH", "40.00"),
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(partial.status, 201, JSON.stringify(partial.payload));
  assert.equal(partial.payload.balance, "60.00");
  assert.equal(partial.payload.paymentCoverage, "PARTIAL");

  const settled = await request("/api/v1/payments", {
    method: "POST",
    body: {
      orderId: partial.payload.id,
      paymentMethod: "CARD",
      amount: "60.00",
      paidAt: "2026-11-03T18:00:00.000Z",
      reference: "CARD-2",
      notes: null,
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(settled.status, 201, JSON.stringify(settled.payload));
  assert.equal(settled.payload.order.balance, "0.00");
  assert.equal(settled.payload.order.payments.length, 2);

  const costCountBeforeCustom = await prisma.costCalculation.count();
  const custom = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "COMPLETED",
      items: [
        {
          productId: null,
          variantId: null,
          description: "Reparación",
          quantity: "1",
          unitPrice: "150.00",
        },
      ],
      delivery: null,
      payment: directPayment("BANK_TRANSFER", "150.00"),
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(custom.status, 201, JSON.stringify(custom.payload));
  assert.equal(custom.payload.items[0].isCustom, true);
  assert.equal(custom.payload.items[0].productId, null);
  assert.equal(await prisma.costCalculation.count(), costCountBeforeCustom);
  assert.equal(custom.payload.total, "150.00");

  const pendingPaid = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "OPEN",
      items: [directItem(product.id, "90.00")],
      delivery: directDelivery(),
      payment: directPayment("CASH", "30.00"),
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(pendingPaid.status, 201, JSON.stringify(pendingPaid.payload));
  assert.equal(pendingPaid.payload.status, "OPEN");
  assert.equal(pendingPaid.payload.quoteId, null);
  assert.equal(pendingPaid.payload.deliveryAddress.line1, "Calle 2");
  assert.equal(pendingPaid.payload.balance, "60.00");

  const pendingUnpaid = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "OPEN",
      items: [directItem(product.id, "70.00")],
      delivery: directDelivery(),
      payment: null,
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(pendingUnpaid.status, 201, JSON.stringify(pendingUnpaid.payload));
  assert.equal(pendingUnpaid.payload.status, "OPEN");
  assert.equal(pendingUnpaid.payload.balance, "70.00");
  assert.equal(pendingUnpaid.payload.payments.length, 0);

  const beforeReject = await prisma.order.count();
  const deliveredWithoutPayment = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "COMPLETED",
      items: [directItem(product.id)],
      delivery: null,
      payment: null,
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(deliveredWithoutPayment.status, 400);
  const pendingWithoutAddress = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "OPEN",
      items: [directItem(product.id)],
      delivery: null,
      payment: null,
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(pendingWithoutAddress.status, 400);
  const overpay = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "COMPLETED",
      items: [directItem(product.id, "50.00")],
      delivery: null,
      payment: directPayment("CASH", "50.01"),
    },
    ...(await authorized(sales.cookies)),
  });
  assert.equal(overpay.status, 400);
  assert.equal(await prisma.order.count(), beforeReject);

  const productionDenied = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "OPEN",
      items: [directItem(product.id)],
      delivery: directDelivery(),
      payment: null,
    },
    ...(await authorized(production.cookies)),
  });
  assert.equal(productionDenied.status, 403);
  assert.equal(await prisma.order.count(), beforeReject);

  const quotePermission = await prisma.permission.findUnique({ where: { key: "quotes.manage" } });
  assert.ok(quotePermission);
  const quotesOnlyRole = await prisma.role.create({
    data: { name: "Solo cotizaciones", description: "quotes.manage" },
  });
  await prisma.rolePermission.create({
    data: { roleId: quotesOnlyRole.id, permissionId: quotePermission.id },
  });
  const quotesOnlyCreated = await request("/api/v1/users", {
    method: "POST",
    body: {
      name: "Solo cotizaciones",
      email: "quotes-only-commerce@kubo.test",
      password: "role-password",
      roleId: quotesOnlyRole.id,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(quotesOnlyCreated.status, 201, JSON.stringify(quotesOnlyCreated.payload));
  const quotesOnly = await signIn("quotes-only-commerce@kubo.test", "role-password");
  assert.equal(quotesOnly.status, 200);
  const paymentDenied = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "COMPLETED",
      items: [directItem(product.id)],
      delivery: null,
      payment: directPayment("CASH", "80.00"),
    },
    ...(await authorized(quotesOnly.cookies)),
  });
  assert.equal(paymentDenied.status, 403);
  assert.equal(await prisma.order.count(), beforeReject);
  const pendingWithoutPaymentPermission = await request("/api/v1/orders", {
    method: "POST",
    body: {
      customerId: customer.payload.id,
      status: "OPEN",
      items: [directItem(product.id, "55.00")],
      delivery: directDelivery(),
      payment: null,
    },
    ...(await authorized(quotesOnly.cookies)),
  });
  assert.equal(pendingWithoutPaymentPermission.status, 201, JSON.stringify(pendingWithoutPaymentPermission.payload));

  const eligible = await request("/api/v1/production/eligible-orders", { cookies: admin.cookies });
  assert.equal(eligible.status, 200, JSON.stringify(eligible.payload));
  assert.equal(
    eligible.payload.orders.some((item) => item.id === partial.payload.id),
    false,
  );
  assert.equal(
    eligible.payload.orders.some((item) => item.id === pendingUnpaid.payload.id),
    true,
  );
  const ready = await request("/api/v1/deliveries/ready", { cookies: admin.cookies });
  assert.equal(ready.status, 200, JSON.stringify(ready.payload));
  assert.equal(
    ready.payload.orders.some((item) => item.id === partial.payload.id),
    false,
  );
  const itemIds = partial.payload.items.map((item) => item.id);
  assert.equal(await prisma.finishedInventoryMovement.count({ where: { orderItemId: { in: itemIds } } }), 0);
});
