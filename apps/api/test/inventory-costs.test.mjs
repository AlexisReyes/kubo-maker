import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_inventory_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-inventory@kubo.test";
const adminPassword = "administrator-password";
const origin = "http://127.0.0.1:3000";

process.env.DATABASE_URL = databaseUrl;
process.env.WEB_ORIGINS = origin;
process.env.BETTER_AUTH_URL = origin;
process.env.BETTER_AUTH_SECRET = "test-better-auth-secret-with-32chars-min";
process.env.KUBO_ADMIN_EMAIL = adminEmail;
process.env.KUBO_ADMIN_PASSWORD = adminPassword;
process.env.KUBO_ADMIN_NAME = "Administrador";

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

test("inventory FIFO, immutable history, and reproducible cost snapshots", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-inventory@kubo.test");
  const production = await createRoleUser(admin.cookies, "Producción", "prod-inventory@kubo.test");
  assert.equal((await request("/api/v1/materials")).status, 401);

  const materialDenied = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA", materialType: "PLA" },
    ...(await authorized(sales)),
  });
  assert.equal(materialDenied.status, 403);

  const material = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PLA blanco", materialType: "PLA", brand: "Kubo", color: "Blanco" },
    ...(await authorized(production)),
  });
  assert.equal(material.status, 201, JSON.stringify(material.payload));
  assert.equal(material.payload.stock.remainingGrams, "0.0000");
  assert.equal(material.payload.stock.costPerGram, null);

  const firstLot = await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 1000, purchaseCost: 300, receivedAt: "2026-01-01T00:00:00.000Z", lotCode: "PLA-01" },
    ...(await authorized(production)),
  });
  assert.equal(firstLot.status, 201, JSON.stringify(firstLot.payload));
  assert.equal(firstLot.payload.movement.movementType, "PURCHASE");
  const secondLot = await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 1000, purchaseCost: 350, receivedAt: "2026-02-01T00:00:00.000Z", lotCode: "PLA-02" },
    ...(await authorized(production)),
  });
  assert.equal(secondLot.status, 201, JSON.stringify(secondLot.payload));

  const stock = await request("/api/v1/inventory/stock", { cookies: sales });
  assert.equal(stock.status, 200);
  const pla = stock.payload.stocks.find((item) => item.materialId === material.payload.id);
  assert.equal(pla.remainingGrams, "2000.0000");
  assert.equal(pla.inventoryValue, "650.00");
  assert.equal(pla.costPerGram, "0.325000");
  assert.equal(pla.nextFifoCostPerGram, "0.300000");

  const salesLot = await request(`/api/v1/materials/${material.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 100, purchaseCost: 10 },
    ...(await authorized(sales)),
  });
  assert.equal(salesLot.status, 403);

  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Llaveros" },
    ...(await authorized(admin.cookies)),
  });
  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: "Llavero",
      sku: "LLA-COSTO",
      salePrice: 120,
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(product.status, 201, JSON.stringify(product.payload));
  assert.equal(product.payload.salePrice, "120.00");
  assert.equal(product.payload.suggestedPrice, null);

  const settingsDenied = await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: 2.5,
      laborRateHour: 80,
      globalWastePercentage: 0,
      defaultMargin: 40,
      roundingMode: "INTEGER",
    },
    ...(await authorized(production)),
  });
  assert.equal(settingsDenied.status, 403);

  const printer = await request("/api/v1/costs/printers", {
    method: "POST",
    body: {
      name: "Taller 1",
      model: "Bambu",
      powerKw: 0.2,
      acquisitionCost: 10000,
      residualValue: 1000,
      usefulLifeHours: 900,
      maintenanceCostPerHour: 5,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(printer.status, 201, JSON.stringify(printer.payload));
  assert.equal(printer.payload.depreciationPerHour, "10.0000");

  const settings = await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: 2.5,
      laborRateHour: 80,
      globalWastePercentage: 0,
      defaultMargin: 40,
      roundingMode: "INTEGER",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(settings.status, 201, JSON.stringify(settings.payload));

  const marginRejected = await request("/api/v1/costs/margins", {
    method: "POST",
    body: { scopeType: "PRODUCT", productId: product.payload.id, marginPercentage: 100 },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(marginRejected.status, 400);

  const priced = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      productId: product.payload.id,
      printerId: printer.payload.id,
      printHours: 3,
      laborHours: 0.5,
      materials: [{ materialId: material.payload.id, weightG: 1500 }],
      additionalItems: [{ description: "Empaque", amount: 12.5 }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(priced.status, 201, JSON.stringify(priced.payload));
  assert.equal(priced.payload.calculation.materialCost, "475.00");
  assert.equal(priced.payload.calculation.electricityCost, "1.50");
  assert.equal(priced.payload.calculation.maintenanceCost, "15.00");
  assert.equal(priced.payload.calculation.depreciationCost, "30.00");
  assert.equal(priced.payload.calculation.laborCost, "40.00");
  assert.equal(priced.payload.calculation.additionalCost, "12.50");
  assert.equal(priced.payload.calculation.totalCost, "574.00");
  assert.equal(priced.payload.calculation.suggestedPrice, "957.00");
  assert.equal(priced.payload.salePrice, "120.00");
  assert.equal(priced.payload.calculation.settingsSnapshot.electricityPriceKwh, "2.5000");
  assert.equal(priced.payload.calculation.settingsSnapshot.marginSource, "DEFAULT");

  const productionQuote = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: { printHours: 0, laborHours: 0, materials: [] },
    ...(await authorized(production)),
  });
  assert.equal(productionQuote.status, 403);

  const pricedProduct = await request(`/api/v1/products/${product.payload.id}`, { cookies: admin.cookies });
  assert.equal(pricedProduct.payload.salePrice, "120.00");
  assert.equal(pricedProduct.payload.suggestedPrice, "957.00");

  const variant = await request(`/api/v1/products/${product.payload.id}/variants`, {
    method: "POST",
    body: { name: "Rojo", sku: "LLA-COSTO-R" },
    ...(await authorized(admin.cookies)),
  });
  const variantMargin = await request("/api/v1/costs/margins", {
    method: "POST",
    body: { scopeType: "VARIANT", variantId: variant.payload.id, marginPercentage: 10 },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(variantMargin.status, 201, JSON.stringify(variantMargin.payload));
  const variantPrice = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      variantId: variant.payload.id,
      printerId: printer.payload.id,
      printHours: 3,
      laborHours: 0.5,
      materials: [{ materialId: material.payload.id, weightG: 1500 }],
      additionalItems: [{ description: "Empaque", amount: 12.5 }],
    },
    ...(await authorized(sales)),
  });
  assert.equal(variantPrice.status, 201, JSON.stringify(variantPrice.payload));
  assert.equal(variantPrice.payload.calculation.settingsSnapshot.marginSource, "VARIANT");
  assert.equal(variantPrice.payload.calculation.suggestedPrice, "638.00");
  assert.equal(variantPrice.payload.salePrice, "120.00");

  const nextSettings = await request("/api/v1/costs/settings", {
    method: "POST",
    body: {
      electricityPriceKwh: 10,
      laborRateHour: 80,
      globalWastePercentage: 0,
      defaultMargin: 40,
      roundingMode: "INTEGER",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(nextSettings.status, 201, JSON.stringify(nextSettings.payload));
  const calculations = await request("/api/v1/costs/calculations?limit=10", { cookies: sales });
  const original = calculations.payload.calculations.find((item) => item.id === priced.payload.calculation.id);
  assert.equal(original.settingsSnapshot.electricityPriceKwh, "2.5000");
  assert.equal(original.electricityCost, "1.50");
  assert.equal(original.suggestedPrice, "957.00");
  const refreshed = await request(`/api/v1/products/${product.payload.id}`, { cookies: admin.cookies });
  assert.equal(refreshed.payload.salePrice, "120.00");
  assert.notEqual(refreshed.payload.suggestedPrice, "120.00");

  const consumed = await request("/api/v1/inventory/consumptions", {
    method: "POST",
    body: { materialId: material.payload.id, quantityG: 1500, referenceType: "manual" },
    ...(await authorized(production)),
  });
  assert.equal(consumed.status, 201, JSON.stringify(consumed.payload));
  assert.equal(consumed.payload.totalCost, "475.00");
  assert.deepEqual(
    consumed.payload.allocations.map((item) => item.grams),
    ["1000.0000", "500.0000"],
  );
  const detail = await request(`/api/v1/materials/${material.payload.id}`, { cookies: production });
  const oldest = detail.payload.lots.find((lot) => lot.lotCode === "PLA-01");
  const newer = detail.payload.lots.find((lot) => lot.lotCode === "PLA-02");
  assert.equal(oldest.remainingWeightG, "0.0000");
  assert.equal(newer.remainingWeightG, "500.0000");
  assert.equal(detail.payload.stock.remainingGrams, "500.0000");

  const tooMuch = await request("/api/v1/inventory/consumptions", {
    method: "POST",
    body: { materialId: material.payload.id, quantityG: 500.0001 },
    ...(await authorized(production)),
  });
  assert.equal(tooMuch.status, 409);
  assert.equal(tooMuch.payload.code, "insufficient_stock");

  const restored = await request("/api/v1/inventory/adjustments", {
    method: "POST",
    body: { lotId: oldest.id, direction: "in", quantityG: 1000 },
    ...(await authorized(production)),
  });
  assert.equal(restored.status, 201, JSON.stringify(restored.payload));
  const over = await request("/api/v1/inventory/adjustments", {
    method: "POST",
    body: { lotId: oldest.id, direction: "in", quantityG: 1 },
    ...(await authorized(production)),
  });
  assert.equal(over.status, 409);
  assert.equal(over.payload.code, "lot_capacity");

  await assert.rejects(() => prisma.inventoryMovement.update({ where: { id: firstLot.payload.movement.id }, data: { notes: "changed" } }));
  await assert.rejects(() => prisma.inventoryMovement.delete({ where: { id: firstLot.payload.movement.id } }));
  await assert.rejects(() =>
    prisma.materialLot.update({ where: { id: firstLot.payload.lot.id }, data: { purchaseCost: "1.00" } }),
  );
  await assert.rejects(() =>
    prisma.materialLot.update({ where: { id: oldest.id }, data: { remainingWeightG: "-1" } }),
  );
  await assert.rejects(() =>
    prisma.costCalculation.update({
      where: { id: priced.payload.calculation.id },
      data: { suggestedPrice: "1.00" },
    }),
  );

  const scarce = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "PETG", materialType: "PETG", wastePercentage: 10 },
    ...(await authorized(production)),
  });
  await request(`/api/v1/materials/${scarce.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 1000, purchaseCost: 100, receivedAt: "2026-01-01T00:00:00.000Z" },
    ...(await authorized(production)),
  });
  const wasted = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      printHours: 0,
      laborHours: 0,
      materials: [{ materialId: scarce.payload.id, weightG: 1000 }],
      saveProfile: false,
    },
    ...(await authorized(sales)),
  });
  assert.equal(wasted.status, 409);
  assert.equal(wasted.payload.code, "insufficient_stock");

  const raceMaterial = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "ABS", materialType: "ABS" },
    ...(await authorized(production)),
  });
  await request(`/api/v1/materials/${raceMaterial.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 1000, purchaseCost: 100 },
    ...(await authorized(production)),
  });
  const authA = await authorized(production);
  const authB = await authorized(production);
  const [firstRace, secondRace] = await Promise.all([
    request("/api/v1/inventory/consumptions", {
      method: "POST",
      body: { materialId: raceMaterial.payload.id, quantityG: 1000 },
      ...authA,
    }),
    request("/api/v1/inventory/consumptions", {
      method: "POST",
      body: { materialId: raceMaterial.payload.id, quantityG: 1000 },
      ...authB,
    }),
  ]);
  assert.deepEqual([firstRace.status, secondRace.status].sort(), [201, 409]);
  const raceStock = await request(`/api/v1/materials/${raceMaterial.payload.id}`, { cookies: production });
  assert.equal(raceStock.payload.stock.remainingGrams, "0.0000");

  const paused = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "TPU", materialType: "TPU" },
    ...(await authorized(production)),
  });
  const pausedLot = await request(`/api/v1/materials/${paused.payload.id}/lots`, {
    method: "POST",
    body: { initialWeightG: 100, purchaseCost: 20 },
    ...(await authorized(production)),
  });
  const deactivated = await request(`/api/v1/materials/${paused.payload.id}/active`, {
    method: "PATCH",
    body: { isActive: false },
    ...(await authorized(production)),
  });
  assert.equal(deactivated.status, 200);
  const pausedAdjustment = await request("/api/v1/inventory/adjustments", {
    method: "POST",
    body: { lotId: pausedLot.payload.lot.id, direction: "out", quantityG: 1 },
    ...(await authorized(production)),
  });
  assert.equal(pausedAdjustment.status, 409);
  assert.equal(pausedAdjustment.payload.code, "material_inactive");

  const overlap = await request("/api/v1/materials", {
    method: "POST",
    body: { name: "Nylon", materialType: "Nylon" },
    ...(await authorized(production)),
  });
  let purchasedGrams = 0;
  let consumedGrams = 0;
  for (let round = 0; round < 4; round += 1) {
    const receiptAuth = await authorized(production);
    const leftAuth = await authorized(production);
    const rightAuth = await authorized(production);
    const [receipt, left, right] = await Promise.all([
      request(`/api/v1/materials/${overlap.payload.id}/lots`, {
        method: "POST",
        body: { initialWeightG: 100, purchaseCost: 10 },
        ...receiptAuth,
      }),
      request("/api/v1/inventory/consumptions", {
        method: "POST",
        body: { materialId: overlap.payload.id, quantityG: 100 },
        ...leftAuth,
      }),
      request("/api/v1/inventory/consumptions", {
        method: "POST",
        body: { materialId: overlap.payload.id, quantityG: 100 },
        ...rightAuth,
      }),
    ]);
    assert.equal(receipt.status, 201, JSON.stringify(receipt.payload));
    for (const result of [left, right]) {
      if (result.status === 201) consumedGrams += 100;
      else assert.equal(result.status, 409, JSON.stringify(result.payload));
    }
    purchasedGrams += 100;
  }
  const overlapStock = await request(`/api/v1/materials/${overlap.payload.id}`, { cookies: production });
  assert.equal(overlapStock.payload.stock.remainingGrams, (purchasedGrams - consumedGrams).toFixed(4));
  assert.ok(consumedGrams <= purchasedGrams);

  const editableProduct = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: "Pieza impresora",
      sku: "IMP-VALORES",
      salePrice: 50,
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(editableProduct.status, 201, JSON.stringify(editableProduct.payload));
  const editablePrinter = await request("/api/v1/costs/printers", {
    method: "POST",
    body: {
      name: "Taller editable",
      model: "X1",
      powerKw: 1,
      acquisitionCost: 1000,
      residualValue: 0,
      usefulLifeHours: 1000,
      maintenanceCostPerHour: 1,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(editablePrinter.status, 201, JSON.stringify(editablePrinter.payload));
  const savedCalculation = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      productId: editableProduct.payload.id,
      printerId: editablePrinter.payload.id,
      printHours: 6,
      laborHours: 0,
      materials: [],
    },
    ...(await authorized(sales)),
  });
  assert.equal(savedCalculation.status, 201, JSON.stringify(savedCalculation.payload));
  assert.equal(savedCalculation.payload.calculation.electricityCost, "60.00");
  assert.equal(savedCalculation.payload.calculation.maintenanceCost, "6.00");
  assert.equal(savedCalculation.payload.calculation.depreciationCost, "6.00");
  assert.equal(savedCalculation.payload.calculation.totalCost, "72.00");
  assert.equal(savedCalculation.payload.calculation.suggestedPrice, "120.00");
  assert.equal(savedCalculation.payload.calculation.settingsSnapshot.printer.powerKw, "1.0000");

  const deniedEdit = await request(`/api/v1/costs/printers/${editablePrinter.payload.id}`, {
    method: "PATCH",
    body: { powerKw: 2 },
    ...(await authorized(sales)),
  });
  assert.equal(deniedEdit.status, 403);

  const editedPrinter = await request(`/api/v1/costs/printers/${editablePrinter.payload.id}`, {
    method: "PATCH",
    body: {
      powerKw: 2,
      acquisitionCost: 2000,
      residualValue: 0,
      usefulLifeHours: 1000,
      maintenanceCostPerHour: 2,
    },
    ...(await authorized(production)),
  });
  assert.equal(editedPrinter.status, 200, JSON.stringify(editedPrinter.payload));
  assert.equal(editedPrinter.payload.printer.powerKw, "2.0000");
  assert.equal(editedPrinter.payload.printer.maintenanceCostPerHour, "2.0000");
  assert.equal(editedPrinter.payload.printer.depreciationPerHour, "2.0000");
  assert.equal(editedPrinter.payload.printer.countAcquisitionAsExpense, false);
  assert.equal(editedPrinter.payload.printer.purchasedAt, null);
  assert.equal(editedPrinter.payload.suggestedPrices[0].targetId, editableProduct.payload.id);
  assert.equal(editedPrinter.payload.suggestedPrices[0].suggestedPrice, "240.00");

  const expenseWithoutDate = await request(`/api/v1/costs/printers/${editablePrinter.payload.id}`, {
    method: "PATCH",
    body: {
      countAcquisitionAsExpense: true,
      acquisitionCost: 2000,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(expenseWithoutDate.status, 400, JSON.stringify(expenseWithoutDate.payload));

  const expenseWithDate = await request(`/api/v1/costs/printers/${editablePrinter.payload.id}`, {
    method: "PATCH",
    body: {
      countAcquisitionAsExpense: true,
      acquisitionCost: 2000,
      purchasedAt: "2026-12-01",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(expenseWithDate.status, 200, JSON.stringify(expenseWithDate.payload));
  assert.equal(expenseWithDate.payload.printer.countAcquisitionAsExpense, true);
  assert.equal(expenseWithDate.payload.printer.purchasedAt, "2026-12-01");

  const clearExpense = await request(`/api/v1/costs/printers/${editablePrinter.payload.id}`, {
    method: "PATCH",
    body: { countAcquisitionAsExpense: false },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(clearExpense.status, 200, JSON.stringify(clearExpense.payload));
  assert.equal(clearExpense.payload.printer.countAcquisitionAsExpense, false);
  assert.equal(clearExpense.payload.printer.purchasedAt, null);

  const history = await request(`/api/v1/costs/calculations?productId=${editableProduct.payload.id}&limit=10`, {
    cookies: sales,
  });
  const frozen = history.payload.calculations.find((item) => item.id === savedCalculation.payload.calculation.id);
  assert.equal(frozen.electricityCost, "60.00");
  assert.equal(frozen.maintenanceCost, "6.00");
  assert.equal(frozen.depreciationCost, "6.00");
  assert.equal(frozen.totalCost, "72.00");
  assert.equal(frozen.suggestedPrice, "120.00");
  assert.equal(frozen.settingsSnapshot.printer.powerKw, "1.0000");
  assert.equal(frozen.settingsSnapshot.printer.maintenanceCostPerHour, "1.0000");
  assert.equal(frozen.settingsSnapshot.printer.depreciationPerHour, "1.0000");
  const recalculated = history.payload.calculations.find((item) => item.id !== savedCalculation.payload.calculation.id);
  assert.equal(recalculated.electricityCost, "120.00");
  assert.equal(recalculated.maintenanceCost, "12.00");
  assert.equal(recalculated.depreciationCost, "12.00");
  assert.equal(recalculated.totalCost, "144.00");
  assert.equal(recalculated.suggestedPrice, "240.00");
  assert.equal(recalculated.settingsSnapshot.printer.powerKw, "2.0000");

  const nextCalculation = await request("/api/v1/costs/calculations", {
    method: "POST",
    body: {
      productId: editableProduct.payload.id,
      printerId: editablePrinter.payload.id,
      printHours: 6,
      laborHours: 0,
      materials: [],
      saveProfile: false,
    },
    ...(await authorized(sales)),
  });
  assert.equal(nextCalculation.status, 201, JSON.stringify(nextCalculation.payload));
  assert.equal(nextCalculation.payload.calculation.electricityCost, "120.00");
  assert.equal(nextCalculation.payload.calculation.maintenanceCost, "12.00");
  assert.equal(nextCalculation.payload.calculation.depreciationCost, "12.00");
  assert.equal(nextCalculation.payload.calculation.suggestedPrice, "240.00");
  const stillFrozen = await request(`/api/v1/costs/calculations?productId=${editableProduct.payload.id}&limit=10`, {
    cookies: sales,
  });
  const originalCalculation = stillFrozen.payload.calculations.find(
    (item) => item.id === savedCalculation.payload.calculation.id,
  );
  assert.equal(originalCalculation.totalCost, "72.00");
  assert.equal(originalCalculation.suggestedPrice, "120.00");
  const pricedAgain = await request(`/api/v1/products/${editableProduct.payload.id}`, { cookies: admin.cookies });
  assert.equal(pricedAgain.payload.salePrice, "50.00");
  assert.equal(pricedAgain.payload.suggestedPrice, "240.00");
});

test("printer listing stays available with costs.read and production can manage printers", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const production = await createRoleUser(admin.cookies, "Producción", "prod-printers@kubo.test");
  const sales = await createRoleUser(admin.cookies, "Ventas", "sales-printers@kubo.test");

  const costsPermission = await prisma.permission.findUniqueOrThrow({ where: { key: "costs.read" } });
  const costsOnlyRole = await prisma.role.create({
    data: {
      name: "Solo costos",
      permissions: { create: { permissionId: costsPermission.id } },
    },
  });
  const costsOnlyUser = await request("/api/v1/users", {
    method: "POST",
    body: {
      name: "Solo costos",
      email: "costs-only@kubo.test",
      password: "role-password",
      roleId: costsOnlyRole.id,
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(costsOnlyUser.status, 201, JSON.stringify(costsOnlyUser.payload));
  const costsOnly = await signIn("costs-only@kubo.test", "role-password");
  assert.equal(costsOnly.status, 200);

  const listed = await request("/api/v1/costs/printers", { cookies: costsOnly.cookies });
  assert.equal(listed.status, 200, JSON.stringify(listed.payload));

  const created = await request("/api/v1/costs/printers", {
    method: "POST",
    body: { name: "Producción 1", powerKw: 0.3 },
    ...(await authorized(production)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));

  const salesEdit = await request(`/api/v1/costs/printers/${created.payload.id}`, {
    method: "PATCH",
    body: { powerKw: 0.4 },
    ...(await authorized(sales)),
  });
  assert.equal(salesEdit.status, 403);
});
