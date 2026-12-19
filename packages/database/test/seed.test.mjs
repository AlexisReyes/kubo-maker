import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { after, before, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { seedFoundation } from "../dist/seed.js";
import { ensureDatabase } from "./ensure-database.mjs";

const databaseName = "kubo_maker_seed_test";
const databaseUrl = `postgresql://kubo_maker:kubo_maker_local_only@127.0.0.1:5433/${databaseName}`;
const adminEmail = "admin@kubo.test";
const adminPassword = "administrator-password";

let prisma;

before(async () => {
  ensureDatabase(databaseName);
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
  prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  await prisma.$executeRawUnsafe(
    "TRUNCATE TABLE quality_checks, material_consumptions, production_job_events, production_jobs, production_orders, payments, order_items, orders, quote_items, quotes, product_images, product_variants, products, categories, customers, audit_logs, verifications, sessions, accounts, users, role_permissions, permissions, roles CASCADE",
  );
});

after(async () => {
  await prisma?.$disconnect();
});

test("seed is idempotent for roles, permissions, and the administrator", async () => {
  const env = {
    KUBO_ADMIN_EMAIL: adminEmail,
    KUBO_ADMIN_PASSWORD: adminPassword,
    KUBO_ADMIN_NAME: "Administrador",
  };

  await assert.rejects(
    () =>
      seedFoundation(prisma, {
        KUBO_ADMIN_EMAIL: adminEmail,
        KUBO_ADMIN_PASSWORD: "short",
      }),
    /at least 10/,
  );
  assert.equal(await prisma.user.count(), 0);

  await seedFoundation(prisma, env);
  await seedFoundation(prisma, {
    ...env,
    KUBO_ADMIN_PASSWORD: "another-valid-password",
  });

  const roles = (await prisma.role.findMany()).map((role) => role.name).sort();
  assert.deepEqual(roles, ["Administrador", "Producción", "Ventas"].sort());
  const permissions = (await prisma.permission.findMany()).map((permission) => permission.key).sort();
  assert.deepEqual(permissions, [
    "audit.read",
    "catalog.manage",
    "catalog.read",
    "costs.calculate",
    "costs.manage",
    "costs.read",
    "customers.manage",
    "customers.read",
    "deliveries.manage",
    "deliveries.read",
    "discounts.apply",
    "finished_inventory.manage",
    "finished_inventory.read",
    "inventory.manage",
    "inventory.read",
    "orders.read",
    "payments.manage",
    "payments.read",
    "production.manage",
    "production.read",
    "quotes.manage",
    "quotes.read",
    "users.manage",
  ]);
  assert.equal(await prisma.rolePermission.count(), 48);
  assert.equal(await prisma.user.count(), 1);
  assert.equal(await prisma.account.count(), 1);

  const links = await prisma.rolePermission.findMany({
    include: { role: true, permission: true },
  });
  const byRole = Object.fromEntries(
    ["Administrador", "Ventas", "Producción"].map((name) => [
      name,
      links
        .filter((link) => link.role.name === name)
        .map((link) => link.permission.key)
        .sort(),
    ]),
  );
  assert.deepEqual(byRole.Administrador, [
    "audit.read",
    "catalog.manage",
    "catalog.read",
    "costs.calculate",
    "costs.manage",
    "costs.read",
    "customers.manage",
    "customers.read",
    "deliveries.manage",
    "deliveries.read",
    "discounts.apply",
    "finished_inventory.manage",
    "finished_inventory.read",
    "inventory.manage",
    "inventory.read",
    "orders.read",
    "payments.manage",
    "payments.read",
    "production.manage",
    "production.read",
    "quotes.manage",
    "quotes.read",
    "users.manage",
  ]);
  assert.equal(byRole.Ventas.includes("users.manage"), false);
  assert.equal(byRole.Ventas.includes("inventory.manage"), false);
  assert.equal(byRole.Ventas.includes("catalog.read"), true);
  assert.deepEqual(byRole.Ventas, [
    "catalog.read",
    "costs.calculate",
    "costs.read",
    "customers.manage",
    "customers.read",
    "deliveries.manage",
    "deliveries.read",
    "discounts.apply",
    "finished_inventory.read",
    "inventory.read",
    "orders.read",
    "payments.manage",
    "payments.read",
    "production.read",
    "quotes.manage",
    "quotes.read",
  ]);
  const production = byRole.Producción;
  assert.equal(production.includes("customers.manage"), false);
  assert.equal(production.includes("costs.manage"), false);
  assert.equal(production.includes("quotes.read"), false);
  assert.equal(production.includes("catalog.read"), true);
  assert.deepEqual(production, [
    "catalog.read",
    "costs.read",
    "deliveries.read",
    "finished_inventory.manage",
    "finished_inventory.read",
    "inventory.manage",
    "inventory.read",
    "production.manage",
    "production.read",
  ]);

  const admin = await prisma.user.findUniqueOrThrow({
    where: { email: adminEmail },
    include: { role: true, accounts: true },
  });
  assert.equal(admin.role.name, "Administrador");
  assert.equal(admin.name, "Administrador");
  const credential = admin.accounts.find((account) => account.providerId === "credential");
  assert.ok(credential?.password);
  assert.equal(credential.password.includes(adminPassword), false);
  assert.equal(credential.password.startsWith("$argon2id$"), true);

  await seedFoundation(prisma, {});
  assert.equal(await prisma.user.count(), 1);
  const again = await prisma.account.findFirstOrThrow({
    where: { userId: admin.id, providerId: "credential" },
  });
  assert.equal(again.password, credential.password);
});
