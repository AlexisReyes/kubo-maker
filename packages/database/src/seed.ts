import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import {
  PASSWORD_MIN_LENGTH,
  PERMISSION_AUDIT_READ,
  PERMISSION_CATALOG_MANAGE,
  PERMISSION_CATALOG_READ,
  PERMISSION_COSTS_CALCULATE,
  PERMISSION_COSTS_MANAGE,
  PERMISSION_COSTS_READ,
  PERMISSION_CUSTOMERS_MANAGE,
  PERMISSION_CUSTOMERS_READ,
  PERMISSION_DISCOUNTS_APPLY,
  PERMISSION_INVENTORY_MANAGE,
  PERMISSION_INVENTORY_READ,
  PERMISSION_ORDERS_READ,
  PERMISSION_PAYMENTS_MANAGE,
  PERMISSION_PAYMENTS_READ,
  PERMISSION_DELIVERIES_MANAGE,
  PERMISSION_DELIVERIES_READ,
  PERMISSION_FINISHED_INVENTORY_MANAGE,
  PERMISSION_FINISHED_INVENTORY_READ,
  PERMISSION_PRODUCTION_MANAGE,
  PERMISSION_PRODUCTION_READ,
  PERMISSION_QUOTES_MANAGE,
  PERMISSION_QUOTES_READ,
  PERMISSION_USERS_MANAGE,
  ROLE_ADMINISTRATOR,
  ROLE_PRODUCTION,
  ROLE_SALES,
  passwordMeetsPolicy,
} from "@kubo-maker/shared";

const ROLES = [
  {
    name: ROLE_ADMINISTRATOR,
    description: "Administra usuarios, permisos, catálogo, clientes, comercial, inventario, costos, producción y auditoría.",
  },
  {
    name: ROLE_SALES,
    description: "Consulta el catálogo, el inventario y el avance de producción; administra clientes, cotizaciones, pedidos y pagos.",
  },
  {
    name: ROLE_PRODUCTION,
    description: "Consulta el catálogo y opera inventario y producción del taller.",
  },
] as const;

const PERMISSIONS = [
  {
    key: PERMISSION_USERS_MANAGE,
    description: "Crear, actualizar y activar o desactivar usuarios.",
  },
  {
    key: PERMISSION_AUDIT_READ,
    description: "Consultar el registro de auditoría.",
  },
  {
    key: PERMISSION_CATALOG_READ,
    description: "Consultar categorías, productos, variantes e imágenes.",
  },
  {
    key: PERMISSION_CATALOG_MANAGE,
    description: "Crear, actualizar y activar o desactivar el catálogo.",
  },
  {
    key: PERMISSION_CUSTOMERS_READ,
    description: "Consultar clientes y su historial comercial.",
  },
  {
    key: PERMISSION_CUSTOMERS_MANAGE,
    description: "Crear, actualizar y activar o desactivar clientes.",
  },
  {
    key: PERMISSION_INVENTORY_READ,
    description: "Consultar materiales, existencias y movimientos.",
  },
  {
    key: PERMISSION_INVENTORY_MANAGE,
    description: "Registrar materiales, lotes, ajustes y consumos.",
  },
  {
    key: PERMISSION_COSTS_READ,
    description: "Consultar parámetros y cálculos de costo.",
  },
  {
    key: PERMISSION_COSTS_CALCULATE,
    description: "Calcular el costo de fabricación y el precio sugerido.",
  },
  {
    key: PERMISSION_COSTS_MANAGE,
    description: "Configurar tarifas, márgenes y redondeo.",
  },
  {
    key: PERMISSION_QUOTES_READ,
    description: "Consultar cotizaciones y descargar su PDF.",
  },
  {
    key: PERMISSION_QUOTES_MANAGE,
    description: "Crear, editar y cambiar el estado de cotizaciones.",
  },
  {
    key: PERMISSION_ORDERS_READ,
    description: "Consultar pedidos y su saldo derivado.",
  },
  {
    key: PERMISSION_PAYMENTS_READ,
    description: "Consultar el historial de pagos de un pedido.",
  },
  {
    key: PERMISSION_PAYMENTS_MANAGE,
    description: "Registrar pagos manuales sobre pedidos.",
  },
  {
    key: PERMISSION_DISCOUNTS_APPLY,
    description: "Aplicar descuentos por partida o documento.",
  },
  {
    key: PERMISSION_PRODUCTION_READ,
    description: "Consultar órdenes de fabricación, trabajos, impresoras, mantenimiento y avance de calidad.",
  },
  {
    key: PERMISSION_PRODUCTION_MANAGE,
    description: "Operar trabajos de producción, impresoras, mantenimiento y control de calidad.",
  },
  {
    key: PERMISSION_FINISHED_INVENTORY_READ,
    description: "Consultar existencias e historial de productos terminados.",
  },
  {
    key: PERMISSION_FINISHED_INVENTORY_MANAGE,
    description: "Registrar entradas manuales de productos terminados.",
  },
  {
    key: PERMISSION_DELIVERIES_READ,
    description: "Consultar entregas y pedidos listos para entrega.",
  },
  {
    key: PERMISSION_DELIVERIES_MANAGE,
    description: "Registrar entregas y sus salidas de inventario.",
  },
] as const;

const ROLE_PERMISSION_KEYS: Record<string, readonly string[]> = {
  [ROLE_ADMINISTRATOR]: [
    PERMISSION_USERS_MANAGE,
    PERMISSION_AUDIT_READ,
    PERMISSION_CATALOG_READ,
    PERMISSION_CATALOG_MANAGE,
    PERMISSION_CUSTOMERS_READ,
    PERMISSION_CUSTOMERS_MANAGE,
    PERMISSION_INVENTORY_READ,
    PERMISSION_INVENTORY_MANAGE,
    PERMISSION_COSTS_READ,
    PERMISSION_COSTS_CALCULATE,
    PERMISSION_COSTS_MANAGE,
    PERMISSION_QUOTES_READ,
    PERMISSION_QUOTES_MANAGE,
    PERMISSION_ORDERS_READ,
    PERMISSION_PAYMENTS_READ,
    PERMISSION_PAYMENTS_MANAGE,
    PERMISSION_DISCOUNTS_APPLY,
    PERMISSION_PRODUCTION_READ,
    PERMISSION_PRODUCTION_MANAGE,
    PERMISSION_FINISHED_INVENTORY_READ,
    PERMISSION_FINISHED_INVENTORY_MANAGE,
    PERMISSION_DELIVERIES_READ,
    PERMISSION_DELIVERIES_MANAGE,
  ],
  [ROLE_SALES]: [
    PERMISSION_CATALOG_READ,
    PERMISSION_CUSTOMERS_READ,
    PERMISSION_CUSTOMERS_MANAGE,
    PERMISSION_INVENTORY_READ,
    PERMISSION_COSTS_READ,
    PERMISSION_COSTS_CALCULATE,
    PERMISSION_QUOTES_READ,
    PERMISSION_QUOTES_MANAGE,
    PERMISSION_ORDERS_READ,
    PERMISSION_PAYMENTS_READ,
    PERMISSION_PAYMENTS_MANAGE,
    PERMISSION_DISCOUNTS_APPLY,
    PERMISSION_PRODUCTION_READ,
    PERMISSION_FINISHED_INVENTORY_READ,
    PERMISSION_DELIVERIES_READ,
    PERMISSION_DELIVERIES_MANAGE,
  ],
  [ROLE_PRODUCTION]: [
    PERMISSION_CATALOG_READ,
    PERMISSION_INVENTORY_READ,
    PERMISSION_INVENTORY_MANAGE,
    PERMISSION_COSTS_READ,
    PERMISSION_PRODUCTION_READ,
    PERMISSION_PRODUCTION_MANAGE,
    PERMISSION_FINISHED_INVENTORY_READ,
    PERMISSION_FINISHED_INVENTORY_MANAGE,
    PERMISSION_DELIVERIES_READ,
  ],
};

export async function seedFoundation(
  prisma: PrismaClient,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  for (const role of ROLES) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
  }

  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { description: permission.description },
      create: permission,
    });
  }

  const roles = await prisma.role.findMany({
    where: { name: { in: Object.keys(ROLE_PERMISSION_KEYS) } },
  });
  const permissions = await prisma.permission.findMany({
    where: { key: { in: PERMISSIONS.map((permission) => permission.key) } },
  });
  const permissionByKey = new Map(permissions.map((permission) => [permission.key, permission]));

  for (const role of roles) {
    const keys = ROLE_PERMISSION_KEYS[role.name] ?? [];
    for (const key of keys) {
      const permission = permissionByKey.get(key);
      if (!permission) {
        throw new Error(`Missing permission ${key} during seed.`);
      }
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }

  const administrator = await prisma.role.findUniqueOrThrow({
    where: { name: ROLE_ADMINISTRATOR },
  });
  const existingAdministrator = await prisma.user.findFirst({
    where: { roleId: administrator.id },
  });
  if (existingAdministrator) {
    return;
  }

  const email = env.KUBO_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.KUBO_ADMIN_PASSWORD ?? "";
  const name = env.KUBO_ADMIN_NAME?.trim() || "Administrador";
  if (!email || !env.KUBO_ADMIN_PASSWORD) {
    throw new Error(
      "Set KUBO_ADMIN_EMAIL and KUBO_ADMIN_PASSWORD before seeding the first administrator.",
    );
  }
  if (!email.includes("@") || email.length > 255) {
    throw new Error("KUBO_ADMIN_EMAIL is invalid.");
  }
  if (!passwordMeetsPolicy(password)) {
    throw new Error(
      `KUBO_ADMIN_PASSWORD must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    );
  }
  if (name.length > 150) {
    throw new Error("KUBO_ADMIN_NAME must be at most 150 characters.");
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        roleId: administrator.id,
        name,
        email,
        emailVerified: true,
      },
    });
    await tx.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: passwordHash,
      },
    });
  });
}
