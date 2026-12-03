import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import {
  PASSWORD_MIN_LENGTH,
  PERMISSION_AUDIT_READ,
  PERMISSION_USERS_MANAGE,
  ROLE_ADMINISTRATOR,
  ROLE_PRODUCTION,
  ROLE_SALES,
  passwordMeetsPolicy,
} from "@kubo-maker/shared";

const ROLES = [
  {
    name: ROLE_ADMINISTRATOR,
    description: "Administra usuarios, permisos y auditoría.",
  },
  {
    name: ROLE_SALES,
    description: "Opera el flujo comercial cuando esos módulos existan.",
  },
  {
    name: ROLE_PRODUCTION,
    description: "Opera producción y calidad cuando esos módulos existan.",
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
] as const;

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

  const administrator = await prisma.role.findUniqueOrThrow({
    where: { name: ROLE_ADMINISTRATOR },
  });
  const permissions = await prisma.permission.findMany({
    where: { key: { in: PERMISSIONS.map((permission) => permission.key) } },
  });

  for (const permission of permissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: administrator.id,
          permissionId: permission.id,
        },
      },
      update: {},
      create: { roleId: administrator.id, permissionId: permission.id },
    });
  }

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
