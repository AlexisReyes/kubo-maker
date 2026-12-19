import { Injectable } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "@kubo-maker/auth";
import { apiError } from "../http/api-error";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../security/authenticated-request";

const profileInclude = {
  role: {
    include: {
      permissions: { include: { permission: true } },
    },
  },
} as const;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async authenticate(cookieHeader: string | undefined): Promise<AuthenticatedUser> {
    const auth = getAuth();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders({ cookie: cookieHeader ?? "" }),
      query: { disableRefresh: true },
    });
    if (!session?.user?.id || !session.session?.id) {
      throw apiError("unauthorized", "unauthenticated", "Authentication is required.");
    }

    const user = await this.prisma.client.user.findUnique({
      where: { id: session.user.id },
      include: profileInclude,
    });
    if (!user?.active) {
      throw apiError("unauthorized", "unauthenticated", "Authentication is required.");
    }

    return {
      id: user.id,
      sessionId: session.session.id,
      name: user.name,
      email: user.email,
      active: user.active,
      role: { id: user.role.id, name: user.role.name },
      permissions: user.role.permissions.map((item) => item.permission.key),
      failedAttempts: user.failedAttempts,
      lockedUntil: user.lockedUntil?.toISOString() ?? null,
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    };
  }

  profile(user: AuthenticatedUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      active: user.active,
      role: user.role,
      permissions: user.permissions,
      failedAttempts: user.failedAttempts,
      lockedUntil: user.lockedUntil,
      lastLoginAt: user.lastLoginAt,
    };
  }
}
