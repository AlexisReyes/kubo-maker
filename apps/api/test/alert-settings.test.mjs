import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_alerts_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-alerts@kubo.test";
const adminPassword = "administrator-password";
const origin = "http://127.0.0.1:3000";
const settingsPath = "/api/v1/alerts/settings";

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
let admin;
let adminId;

function cookiePair(setCookie, name) {
  return setCookie.find((item) => item.startsWith(`${name}=`))?.split(";")[0] ?? "";
}

async function request(pathName, { method = "GET", body, cookies = "", csrf = "" } = {}) {
  const headers = { origin };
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

async function send(cookies, method, pathName, body) {
  const csrf = await request("/api/v1/auth/csrf", { cookies });
  assert.equal(csrf.status, 200, JSON.stringify(csrf.payload));
  return request(pathName, {
    method,
    body,
    cookies: `${cookies}; ${cookiePair(csrf.setCookie, "kubo_csrf")}`,
    csrf: csrf.payload.csrfToken,
  });
}

async function signIn(email, password) {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  assert.equal(response.status, 200);
  const setCookie = response.headers.getSetCookie?.() ?? [];
  return cookiePair(setCookie, "better-auth.session_token") || cookiePair(setCookie, "__Secure-better-auth.session_token");
}

async function createRoleUser(roleName, email) {
  const roles = await request("/api/v1/roles", { cookies: admin });
  const role = roles.payload.roles.find((item) => item.name === roleName);
  const created = await send(admin, "POST", "/api/v1/users", {
    name: roleName,
    email,
    password: "role-password",
    roleId: role.id,
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  return signIn(email, "role-password");
}

async function userWithPermissions(name, email, keys) {
  const permissions = await prisma.permission.findMany({ where: { key: { in: keys } } });
  assert.equal(permissions.length, keys.length);
  const role = await prisma.role.create({ data: { name, description: name } });
  await prisma.rolePermission.createMany({
    data: permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  return createRoleUser(name, email);
}

async function materialWithStock(name, grams) {
  const material = await send(admin, "POST", "/api/v1/materials", { name, materialType: "PLA" });
  assert.equal(material.status, 201, JSON.stringify(material.payload));
  const lot = await send(admin, "POST", `/api/v1/materials/${material.payload.id}/lots`, {
    initialWeightG: grams,
    purchaseCost: "100.00",
    receivedAt: new Date().toISOString(),
  });
  assert.equal(lot.status, 201, JSON.stringify(lot.payload));
}

async function productWithStock(categoryId, name, quantity) {
  const product = await prisma.product.create({
    data: { categoryId, name, sku: name, salePrice: "10.00", productType: "STANDARD" },
  });
  await prisma.finishedInventoryMovement.create({
    data: { productId: product.id, movementType: "IN_MANUAL", quantity, userId: adminId },
  });
}

async function dashboard() {
  const response = await request("/api/v1/dashboard", { cookies: admin });
  assert.equal(response.status, 200, JSON.stringify(response.payload));
  return response.payload;
}

const names = (block) => block.items.map((item) => item.name).sort();

before(async () => {
  storageDir = await mkdtemp(path.join(tmpdir(), "kubo-alerts-"));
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
    "TRUNCATE TABLE alert_settings, finished_inventory_movements, printer_maintenance_schedules, inventory_movements, material_lots, materials, printers, products, categories, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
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
  admin = await signIn(adminEmail, adminPassword);
  adminId = (await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } })).id;
});

after(async () => {
  await app?.close();
  await prisma?.$disconnect();
  if (storageDir) await rm(storageDir, { recursive: true, force: true });
});

test("settings start unset and report the built-in defaults", async () => {
  const response = await request(settingsPath, { cookies: admin });
  assert.equal(response.status, 200, JSON.stringify(response.payload));
  assert.deepEqual(response.payload, {
    finishedStock: { defaultMinimum: 2, minimum: null, categories: [] },
    materials: { defaultMinimumGrams: 500, minimumGrams: null },
    maintenance: { defaultSoonDays: { weekly: 3, longer: 7 }, soonDays: null },
  });
});

test("the material minimum drives the dashboard and clearing it restores 500 g", async () => {
  await materialWithStock("Poco", "499");
  await materialWithStock("Medio", "600");
  assert.deepEqual(names((await dashboard()).lowMaterials), ["Poco"]);

  const saved = await send(admin, "PUT", `${settingsPath}/materials`, { minimumGrams: 1000 });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.equal(saved.payload.materials.minimumGrams, 1000);
  const raised = await dashboard();
  assert.deepEqual(names(raised.lowMaterials), ["Medio", "Poco"]);
  assert.equal(raised.lowMaterials.minimumGrams, 1000);

  await send(admin, "PUT", `${settingsPath}/materials`, { minimumGrams: null });
  const restored = await dashboard();
  assert.deepEqual(names(restored.lowMaterials), ["Poco"]);
  assert.equal(restored.lowMaterials.minimumGrams, 500);
});

test("a category minimum overrides the general stock minimum", async () => {
  const toys = await prisma.category.create({ data: { name: "Juguetes" } });
  const decor = await prisma.category.create({ data: { name: "Decoración" } });
  await productWithStock(toys.id, "Robot", "3");
  await productWithStock(decor.id, "Maceta", "3");
  await productWithStock(decor.id, "Florero", "1");
  assert.deepEqual(names((await dashboard()).lowFinished), ["Florero"]);

  const saved = await send(admin, "PUT", `${settingsPath}/finished-stock`, {
    minimum: 5,
    categories: [{ categoryId: decor.id, minimum: 1 }],
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  assert.deepEqual(saved.payload.finishedStock, {
    defaultMinimum: 2,
    minimum: 5,
    categories: [
      { id: decor.id, name: "Decoración", minimum: 1 },
      { id: toys.id, name: "Juguetes", minimum: null },
    ],
  });
  assert.deepEqual(names((await dashboard()).lowFinished), ["Robot"]);

  await send(admin, "PUT", `${settingsPath}/finished-stock`, {
    minimum: null,
    categories: [{ categoryId: decor.id, minimum: null }],
  });
  assert.deepEqual(names((await dashboard()).lowFinished), ["Florero"]);
});

test("warning days change the dashboard and the maintenance list", async () => {
  const printer = await send(admin, "POST", "/api/v1/costs/printers", { name: "Taller", powerKw: "0.35" });
  assert.equal(printer.status, 201, JSON.stringify(printer.payload));
  assert.equal((await dashboard()).maintenance.total, 0);

  const saved = await send(admin, "PUT", `${settingsPath}/maintenance`, { soonDays: 10 });
  assert.equal(saved.status, 200, JSON.stringify(saved.payload));
  // A window longer than the weekly interval does not flag tasks that were just scheduled.
  assert.equal((await dashboard()).maintenance.total, 0);

  // Three days in, weekly tasks (fans, belt, build plate) are due in 4 days: outside the default window of 3.
  await prisma.printerMaintenanceSchedule.updateMany({ data: { lastCompletedAt: new Date(Date.now() - 3 * 86_400_000) } });
  assert.equal((await dashboard()).maintenance.total, 3);
  const listed = await request("/api/v1/maintenance?status=SOON", { cookies: admin });
  assert.equal(listed.payload.reminders.soon, 3);

  const done = await send(admin, "POST", `/api/v1/maintenance/${listed.payload.schedules[0].id}/complete`, {});
  assert.ok(done.status < 300, JSON.stringify(done.payload));
  assert.equal((await dashboard()).maintenance.total, 2);

  await send(admin, "PUT", `${settingsPath}/maintenance`, { soonDays: null });
  assert.equal((await dashboard()).maintenance.total, 0);
});

test("invalid values are rejected and nothing is written", async () => {
  for (const minimumGrams of [-1, 1.5, "10", 1_000_001, undefined]) {
    const response = await send(admin, "PUT", `${settingsPath}/materials`, { minimumGrams });
    assert.equal(response.status, 400, `minimumGrams=${minimumGrams}`);
  }
  assert.equal((await send(admin, "PUT", `${settingsPath}/maintenance`, { soonDays: 366 })).status, 400);
  const unknownCategory = await send(admin, "PUT", `${settingsPath}/finished-stock`, {
    minimum: 9,
    categories: [{ categoryId: "00000000-0000-4000-8000-000000000000", minimum: 1 }],
  });
  assert.equal(unknownCategory.status, 404, JSON.stringify(unknownCategory.payload));
  const current = await request(settingsPath, { cookies: admin });
  assert.equal(current.payload.finishedStock.minimum, null);
  assert.equal(current.payload.materials.minimumGrams, null);
});

test("each block needs the manage permission of its area", async () => {
  const sales = await createRoleUser("Ventas", "sales-alerts@kubo.test");
  assert.equal((await request(settingsPath)).status, 401);
  assert.equal((await request(settingsPath, { cookies: sales })).status, 403);
  assert.equal((await send(sales, "PUT", `${settingsPath}/materials`, { minimumGrams: 1 })).status, 403);

  const stockKeeper = await userWithPermissions("Solo inventario", "stock-alerts@kubo.test", ["inventory.manage"]);
  const view = await request(settingsPath, { cookies: stockKeeper });
  assert.equal(view.status, 200);
  assert.equal(view.payload.finishedStock, null);
  assert.equal(view.payload.maintenance, null);
  assert.equal(view.payload.materials.minimumGrams, null);
  assert.equal((await send(stockKeeper, "PUT", `${settingsPath}/maintenance`, { soonDays: 1 })).status, 403);
  assert.equal(
    (await send(stockKeeper, "PUT", `${settingsPath}/finished-stock`, { minimum: 1, categories: [] })).status,
    403,
  );
  const saved = await send(stockKeeper, "PUT", `${settingsPath}/materials`, { minimumGrams: 250 });
  assert.equal(saved.status, 200);
  assert.equal(saved.payload.maintenance, null);

  const entry = await prisma.auditLog.findFirst({
    where: { action: "alert_settings.updated" },
    orderBy: { createdAt: "desc" },
  });
  assert.deepEqual(entry.previousData, { materialMinimumGrams: null });
  assert.deepEqual(entry.newData, { materialMinimumGrams: 250 });
});
