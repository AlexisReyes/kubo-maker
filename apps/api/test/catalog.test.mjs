import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ensureDatabase } from "../../../packages/database/test/ensure-database.mjs";

const require = createRequire(import.meta.url);
const databaseName = "kubo_maker_catalog_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin-catalog@kubo.test";
const adminPassword = "administrator-password";
const origin = "http://127.0.0.1:3000";
const authSecret = "test-better-auth-secret-with-32chars-min";

process.env.DATABASE_URL = databaseUrl;
process.env.WEB_ORIGINS = origin;
process.env.BETTER_AUTH_URL = origin;
process.env.BETTER_AUTH_SECRET = authSecret;
process.env.KUBO_ADMIN_EMAIL = adminEmail;
process.env.KUBO_ADMIN_PASSWORD = adminPassword;
process.env.KUBO_ADMIN_NAME = "Administrador";

let app;
let baseUrl;
let prisma;
let auth;
let storageDir;

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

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
  return {
    status: response.status,
    payload: text ? JSON.parse(text) : null,
    setCookie: response.headers.getSetCookie(),
  };
}

async function issueCsrf(sessionCookies = "") {
  const response = await request("/api/v1/auth/csrf", { cookies: sessionCookies });
  assert.equal(response.status, 200, JSON.stringify(response.payload));
  return {
    token: response.payload.csrfToken,
    cookie: cookiePair(response.setCookie, "kubo_csrf"),
  };
}

async function authorized(sessionCookies) {
  const csrf = await issueCsrf(sessionCookies);
  return {
    cookies: cookieHeader([sessionCookies, csrf.cookie]),
    csrf: csrf.token,
  };
}

async function signIn(email, password) {
  const response = await auth.api.signInEmail({
    body: { email, password },
    asResponse: true,
  });
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const session =
    cookiePair(setCookie, "better-auth.session_token") ||
    cookiePair(setCookie, "__Secure-better-auth.session_token");
  return {
    status: response.status,
    session,
    cookies: session,
  };
}

async function createRoleUser(adminCookies, roleName, email) {
  const roles = await request("/api/v1/roles", { cookies: adminCookies });
  const role = roles.payload.roles.find((item) => item.name === roleName);
  assert.ok(role, roleName);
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
  storageDir = await mkdtemp(path.join(tmpdir(), "kubo-catalog-"));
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
    "TRUNCATE TABLE product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
  );
  await seedFoundation(prisma, process.env);

  const authModule = await import("@kubo-maker/auth");
  auth = authModule.createAuth(prisma);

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
  if (storageDir) {
    await rm(storageDir, { recursive: true, force: true });
  }
});

test("catalog and customers flows enforce permissions, SKU rules, images, and empty history", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const salesCookies = await createRoleUser(admin.cookies, "Ventas", "sales-catalog@kubo.test");
  const productionCookies = await createRoleUser(admin.cookies, "Producción", "prod-catalog@kubo.test");

  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Figuras", description: "Catálogo propio" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(category.status, 201, JSON.stringify(category.payload));

  const duplicateCategory = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "figuras" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(duplicateCategory.status, 409);

  const salesCategory = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "No permitido" },
    ...(await authorized(salesCookies)),
  });
  assert.equal(salesCategory.status, 403);

  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: "Llavero",
      description: "Pieza estándar",
      characteristics: "PLA, 5 cm",
      sku: "LLA-001",
      salePrice: 120,
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(product.status, 201, JSON.stringify(product.payload));
  assert.equal(product.payload.salePrice, "120.00");
  assert.equal(product.payload.unitCost, null);

  const variant = await request(`/api/v1/products/${product.payload.id}/variants`, {
    method: "POST",
    body: { name: "Rojo", sku: "LLA-001-R", salePrice: null },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(variant.status, 201, JSON.stringify(variant.payload));
  assert.equal(variant.payload.salePrice, null);
  assert.equal(variant.payload.effectiveSalePrice, "120.00");

  const crossSku = await request(`/api/v1/products/${product.payload.id}/variants`, {
    method: "POST",
    body: { name: "Duplicado", sku: "LLA-001" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(crossSku.status, 409);

  const csrf = await authorized(admin.cookies);
  const form = new FormData();
  form.append("file", new Blob([PNG_1X1], { type: "image/png" }), "sample.png");
  form.append("variantId", variant.payload.id);
  const upload = await fetch(`${baseUrl}/api/v1/products/${product.payload.id}/images`, {
    method: "POST",
    headers: {
      origin,
      cookie: csrf.cookies,
      "x-csrf-token": csrf.csrf,
    },
    body: form,
  });
  const uploadPayload = await upload.json();
  assert.equal(upload.status, 201, JSON.stringify(uploadPayload));
  assert.equal(uploadPayload.variantId, variant.payload.id);

  const download = await fetch(uploadPayload.downloadPath.replace("/api/v1", `${baseUrl}/api/v1`), {
    headers: { cookie: admin.cookies },
  });
  assert.equal(download.status, 200);
  const bytes = Buffer.from(await download.arrayBuffer());
  assert.deepEqual(bytes, PNG_1X1);

  const invalidImage = await fetch(`${baseUrl}/api/v1/products/${product.payload.id}/images`, {
    method: "POST",
    headers: {
      origin,
      cookie: csrf.cookies,
      "x-csrf-token": csrf.csrf,
    },
    body: (() => {
      const bad = new FormData();
      bad.append("file", new Blob([Buffer.from("not-an-image")], { type: "text/plain" }), "bad.txt");
      return bad;
    })(),
  });
  assert.equal(invalidImage.status, 400);

  const search = await request("/api/v1/products?q=LLA-001-R", { cookies: productionCookies });
  assert.equal(search.status, 200);
  assert.equal(search.payload.products.length, 1);

  const customer = await request("/api/v1/customers", {
    method: "POST",
    body: {
      name: "Cliente Demo",
      phone: "5551234567",
      email: "cliente@kubo.test",
      notes: "Preferencia matutina",
      prospectingSource: "WHATSAPP",
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(customer.status, 201, JSON.stringify(customer.payload));
  assert.equal(customer.payload.prospectingSource, "WHATSAPP");
  assert.equal(customer.payload.totalSold, "0.00");

  const invalidSource = await request("/api/v1/customers", {
    method: "POST",
    body: {
      name: "Cliente inválido",
      prospectingSource: "TWITTER",
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(invalidSource.status, 400);

  const otherCustomer = await request("/api/v1/customers", {
    method: "POST",
    body: {
      name: "Cliente Otro",
      prospectingSource: "FACEBOOK",
    },
    ...(await authorized(salesCookies)),
  });
  assert.equal(otherCustomer.status, 201, JSON.stringify(otherCustomer.payload));

  await prisma.order.createMany({
    data: [
      {
        folio: "PED-CAT-1",
        customerId: customer.payload.id,
        status: "OPEN",
        subtotal: "100.00",
        discountAmount: "0.00",
        total: "100.00",
        deliveryName: "Cliente Demo",
        deliveryAddress: { street: "Calle 1", city: "CDMX", state: "CDMX", zip: "01000" },
      },
      {
        folio: "PED-CAT-2",
        customerId: customer.payload.id,
        status: "OPEN",
        subtotal: "50.50",
        discountAmount: "0.00",
        total: "50.50",
        deliveryName: "Cliente Demo",
        deliveryAddress: { street: "Calle 1", city: "CDMX", state: "CDMX", zip: "01000" },
      },
      {
        folio: "PED-CAT-3",
        customerId: otherCustomer.payload.id,
        status: "OPEN",
        subtotal: "20.00",
        discountAmount: "0.00",
        total: "20.00",
        deliveryName: "Cliente Otro",
        deliveryAddress: { street: "Calle 2", city: "CDMX", state: "CDMX", zip: "01000" },
      },
    ],
  });

  const listed = await request("/api/v1/customers?includeInactive=true&limit=100", {
    cookies: salesCookies,
  });
  assert.equal(listed.status, 200);
  const listedDemo = listed.payload.customers.find((item) => item.id === customer.payload.id);
  const listedOther = listed.payload.customers.find((item) => item.id === otherCustomer.payload.id);
  assert.equal(listedDemo.totalSold, "150.50");
  assert.equal(listedDemo.prospectingSource, "WHATSAPP");
  assert.equal(listedOther.totalSold, "20.00");

  const fetched = await request(`/api/v1/customers/${customer.payload.id}`, {
    cookies: salesCookies,
  });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.payload.totalSold, "150.50");
  assert.equal(fetched.payload.prospectingSource, "WHATSAPP");

  const productionCustomer = await request("/api/v1/customers", { cookies: productionCookies });
  assert.equal(productionCustomer.status, 403);

  const history = await request(`/api/v1/customers/${customer.payload.id}/history`, {
    cookies: salesCookies,
  });
  assert.equal(history.status, 200);
  assert.equal(history.payload.quotes.length, 0);
  assert.equal(history.payload.orders.length, 2);

  const audits = await prisma.auditLog.findMany({
    where: { action: { in: ["product_image.created", "customer.created", "product.created"] } },
    orderBy: { createdAt: "desc" },
  });
  assert.ok(audits.length >= 3);
  const imageAudit = audits.find((entry) => entry.action === "product_image.created");
  assert.ok(imageAudit);
  const serialized = JSON.stringify(imageAudit.newData);
  assert.equal(serialized.includes("iVBORw0KGgo"), false);
  assert.equal(serialized.includes(PNG_1X1.toString("base64")), false);

  const storedFiles = await readFile(
    path.join(storageDir, "products", product.payload.id, `${uploadPayload.id}.png`),
  );
  assert.deepEqual(storedFiles, PNG_1X1);
});

test("product unit cost can be created, updated, and cleared", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);

  const category = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Costos", description: "Costo unitario" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(category.status, 201, JSON.stringify(category.payload));

  const created = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: category.payload.id,
      name: "Soporte",
      sku: "SOP-001",
      salePrice: 80,
      unitCost: "10.00",
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(created.status, 201, JSON.stringify(created.payload));
  assert.equal(created.payload.unitCost, "10.00");

  const updated = await request(`/api/v1/products/${created.payload.id}`, {
    method: "PATCH",
    body: { salePrice: "90.00", unitCost: "12.50" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.payload));
  assert.equal(updated.payload.salePrice, "90.00");
  assert.equal(updated.payload.unitCost, "12.50");

  const cleared = await request(`/api/v1/products/${created.payload.id}`, {
    method: "PATCH",
    body: { unitCost: null },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(cleared.status, 200, JSON.stringify(cleared.payload));
  assert.equal(cleared.payload.unitCost, null);
});

test("category and product edits enforce permissions and uniqueness", async () => {
  const admin = await signIn(adminEmail, adminPassword);
  assert.equal(admin.status, 200);
  const salesCookies = await createRoleUser(admin.cookies, "Ventas", "sales-edit@kubo.test");

  const figures = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Figuras editables", description: "Original" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(figures.status, 201, JSON.stringify(figures.payload));

  const other = await request("/api/v1/categories", {
    method: "POST",
    body: { name: "Llaveros editables" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(other.status, 201, JSON.stringify(other.payload));

  const renamed = await request(`/api/v1/categories/${figures.payload.id}`, {
    method: "PATCH",
    body: { name: "Figuras nuevas", description: "Descripción actualizada" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.payload));
  assert.equal(renamed.payload.name, "Figuras nuevas");
  assert.equal(renamed.payload.description, "Descripción actualizada");

  const duplicate = await request(`/api/v1/categories/${figures.payload.id}`, {
    method: "PATCH",
    body: { name: "llaveros editables" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(duplicate.status, 409);

  const salesEdit = await request(`/api/v1/categories/${figures.payload.id}`, {
    method: "PATCH",
    body: { name: "No permitido" },
    ...(await authorized(salesCookies)),
  });
  assert.equal(salesEdit.status, 403);

  const product = await request("/api/v1/products", {
    method: "POST",
    body: {
      categoryId: figures.payload.id,
      name: "Figura",
      description: "Vieja",
      sku: "FIG-EDIT",
      salePrice: 50,
      unitCost: "8.00",
      productType: "STANDARD",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(product.status, 201, JSON.stringify(product.payload));

  const edited = await request(`/api/v1/products/${product.payload.id}`, {
    method: "PATCH",
    body: {
      name: "Figura editada",
      description: "Nueva",
      categoryId: other.payload.id,
      salePrice: "55.00",
      unitCost: "9.25",
    },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.payload));
  assert.equal(edited.payload.name, "Figura editada");
  assert.equal(edited.payload.description, "Nueva");
  assert.equal(edited.payload.categoryId, other.payload.id);
  assert.equal(edited.payload.salePrice, "55.00");
  assert.equal(edited.payload.unitCost, "9.25");

  const missingCategory = await request(`/api/v1/products/${product.payload.id}`, {
    method: "PATCH",
    body: { categoryId: "00000000-0000-4000-8000-000000000000" },
    ...(await authorized(admin.cookies)),
  });
  assert.equal(missingCategory.status, 400);
  assert.equal(missingCategory.payload.message, "Category does not exist.");
});
