import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { hashPassword } from "@kubo-maker/auth";
import { ROLE_ADMINISTRATOR } from "@kubo-maker/shared";
import { AuditService } from "../audit/audit.service";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";
import { auditUser, presentUser, userInclude, type PublicUser } from "./user-view";

type UserChanges = {
  name?: string;
  email?: string;
  roleId?: string;
  password?: string;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<{ users: PublicUser[] }> {
    const users = await this.prisma.client.user.findMany({
      include: userInclude,
      orderBy: { createdAt: "asc" },
    });
    return { users: users.map((user) => presentUser(user)) };
  }

  async listRoles(): Promise<{ roles: Array<{ id: string; name: string; description: string | null }> }> {
    const roles = await this.prisma.client.role.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true },
    });
    return { roles };
  }

  async create(
    actor: AuthenticatedUser,
    input: { name: string; email: string; password: string; roleId: string },
  ): Promise<PublicUser> {
    const role = await this.prisma.client.role.findUnique({ where: { id: input.roleId } });
    if (!role) {
      throw apiError("bad_request", "validation", "Role does not exist.");
    }
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            emailVerified: true,
            roleId: role.id,
          },
          include: userInclude,
        });
        await tx.account.create({
          data: {
            userId: user.id,
            accountId: user.id,
            providerId: "credential",
            password: passwordHash,
          },
        });
        await this.audit.record(tx, {
          userId: actor.id,
          action: "user.created",
          entityType: "user",
          entityId: user.id,
          newData: auditUser(user),
        });
        return presentUser(user);
      });
    } catch (error) {
      this.rethrowUniqueEmail(error);
      throw error;
    }
  }

  async update(actor: AuthenticatedUser, userId: string, changes: UserChanges): Promise<PublicUser> {
    if (changes.roleId) {
      await this.assertRoleExists(changes.roleId);
    }
    const passwordHash = changes.password ? await hashPassword(changes.password) : undefined;

    try {
      return await this.prisma.client.$transaction(async (tx) => {
        const existing = await this.lockSubject(tx, userId);
        const roleChanged = changes.roleId !== undefined && changes.roleId !== existing.roleId;
        if (roleChanged) {
          await this.assertRetainsAdministrator(tx, existing, { roleId: changes.roleId });
        }
        const user = await tx.user.update({
          where: { id: existing.id },
          data: {
            name: changes.name,
            email: changes.email,
            roleId: changes.roleId,
          },
          include: userInclude,
        });
        if (passwordHash) {
          const updatedAccounts = await tx.account.updateMany({
            where: { userId: existing.id, providerId: "credential" },
            data: { password: passwordHash },
          });
          if (updatedAccounts.count === 0) {
            throw apiError("not_found", "not_found", "Credential account does not exist.");
          }
        }
        if (roleChanged || passwordHash) {
          await this.revokeSessions(tx, existing.id);
        }
        if (passwordHash) {
          await this.invalidateResetTokens(tx, existing.id);
        }
        await this.audit.record(tx, {
          userId: actor.id,
          action: "user.updated",
          entityType: "user",
          entityId: user.id,
          previousData: auditUser(existing),
          newData: auditUser(user),
        });
        return presentUser(user);
      });
    } catch (error) {
      this.rethrowUniqueEmail(error);
      throw error;
    }
  }

  async setActive(actor: AuthenticatedUser, userId: string, active: boolean): Promise<PublicUser> {
    return this.prisma.client.$transaction(async (tx) => {
      const existing = await this.lockSubject(tx, userId);
      if (existing.active === active) {
        return presentUser(existing);
      }
      if (!active) {
        await this.assertRetainsAdministrator(tx, existing, { active: false });
      }
      const user = await tx.user.update({
        where: { id: existing.id },
        data: { active },
        include: userInclude,
      });
      if (!active) {
        await this.revokeSessions(tx, existing.id);
        await this.invalidateResetTokens(tx, existing.id);
      }
      await this.audit.record(tx, {
        userId: actor.id,
        action: active ? "user.activated" : "user.deactivated",
        entityType: "user",
        entityId: user.id,
        previousData: auditUser(existing),
        newData: auditUser(user),
      });
      return presentUser(user);
    });
  }

  private async lockSubject(tx: Prisma.TransactionClient, userId: string) {
    const administrator = await tx.role.findUniqueOrThrow({ where: { name: ROLE_ADMINISTRATOR } });
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM users
      WHERE id = ${userId}::uuid
         OR (role_id = ${administrator.id}::uuid AND active = true)
      ORDER BY id
      FOR UPDATE
    `;
    if (!locked.some((row) => row.id === userId)) {
      throw apiError("not_found", "not_found", "User does not exist.");
    }
    return tx.user.findUniqueOrThrow({
      where: { id: userId },
      include: userInclude,
    });
  }

  private async assertRoleExists(roleId: string): Promise<void> {
    const role = await this.prisma.client.role.findUnique({ where: { id: roleId } });
    if (!role) {
      throw apiError("bad_request", "validation", "Role does not exist.");
    }
  }

  private async assertRetainsAdministrator(
    tx: Prisma.TransactionClient,
    user: { id: string; role: { name: string }; active: boolean },
    next: { active?: boolean; roleId?: string },
  ): Promise<void> {
    if (user.role.name !== ROLE_ADMINISTRATOR || !user.active) {
      return;
    }
    const administrator = await tx.role.findUniqueOrThrow({
      where: { name: ROLE_ADMINISTRATOR },
    });
    const losesAccess = next.active === false || (next.roleId !== undefined && next.roleId !== administrator.id);
    if (!losesAccess) {
      return;
    }
    const remaining = await tx.user.count({
      where: { roleId: administrator.id, active: true, id: { not: user.id } },
    });
    if (remaining === 0) {
      throw apiError(
        "conflict",
        "last_administrator",
        "The last active administrator cannot be removed.",
      );
    }
  }

  private async invalidateResetTokens(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.verification.deleteMany({
      where: {
        value: userId,
        identifier: { startsWith: "reset-password:" },
      },
    });
  }

  private async revokeSessions(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    await tx.session.deleteMany({ where: { userId } });
  }

  private rethrowUniqueEmail(error: unknown): void {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw apiError("conflict", "email_taken", "Email is already in use.");
    }
  }
}
