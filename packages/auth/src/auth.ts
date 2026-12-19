import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_RESET_TTL_MS,
  SESSION_IDLE_MS,
  SESSION_REFRESH_MS,
  clearedLoginFailures,
  isLocked,
  nextFailedLogin,
} from "@kubo-maker/shared";
import { PrismaClient, createPrismaClient } from "@kubo-maker/database";
import { passwordResetMail } from "./mail.js";
import { hashPassword, verifyPassword } from "./password.js";

const IDLE_SECONDS = Math.floor(SESSION_IDLE_MS / 1000);
const REFRESH_SECONDS = Math.floor(SESSION_REFRESH_MS / 1000);
const RESET_SECONDS = Math.floor(PASSWORD_RESET_TTL_MS / 1000);

function webOrigins(): string[] {
  const configured =
    process.env.WEB_ORIGINS ??
    process.env.WEB_ORIGIN ??
    process.env.BETTER_AUTH_URL ??
    "http://127.0.0.1:3000,http://localhost:3000";
  return configured
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter((origin) => origin.length > 0);
}

function requireSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be set to at least 32 characters.");
  }
  return secret;
}

export function createAuth(prisma: PrismaClient = createPrismaClient()) {
  const origins = webOrigins();
  const baseURL = process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ?? origins[0] ?? "http://127.0.0.1:3000";

  return betterAuth({
    appName: "Kubo Maker",
    baseURL,
    basePath: "/api/auth",
    secret: requireSecret(),
    trustedOrigins: origins,
    database: prismaAdapter(prisma, {
      provider: "postgresql",
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: RESET_SECONDS,
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: hashPassword,
        verify: verifyPassword,
      },
      sendResetPassword: async ({ user, token }) => {
        void passwordResetMail.send({
          to: user.email,
          resetUrl: `${baseURL}/reset-password?token=${encodeURIComponent(token)}`,
        });
      },
    },
    session: {
      expiresIn: IDLE_SECONDS,
      updateAge: REFRESH_SECONDS,
      modelName: "session",
    },
    user: {
      modelName: "user",
      additionalFields: {
        roleId: {
          type: "string",
          required: true,
          input: false,
          returned: true,
        },
        active: {
          type: "boolean",
          required: true,
          defaultValue: true,
          input: false,
          returned: true,
        },
        failedAttempts: {
          type: "number",
          required: true,
          defaultValue: 0,
          input: false,
          returned: true,
        },
        lockedUntil: {
          type: "date",
          required: false,
          input: false,
          returned: true,
        },
        lastLoginAt: {
          type: "date",
          required: false,
          input: false,
          returned: true,
        },
      },
    },
    account: {
      modelName: "account",
    },
    verification: {
      modelName: "verification",
    },
    advanced: {
      database: {
        generateId: "uuid",
      },
      useSecureCookies: process.env.COOKIE_SECURE === "true",
      defaultCookieAttributes: {
        sameSite: "lax",
        httpOnly: true,
      },
    },
    databaseHooks: {
      verification: {
        create: {
          before: async (data) => {
            if (typeof data.identifier === "string" && data.identifier.startsWith("reset-password:")) {
              await prisma.verification.deleteMany({
                where: {
                  value: String(data.value),
                  identifier: { startsWith: "reset-password:" },
                },
              });
            }
            return { data };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (
          ctx.path === "/change-password" ||
          ctx.path === "/update-user" ||
          ctx.path === "/change-email" ||
          ctx.path === "/delete-user"
        ) {
          throw new APIError("FORBIDDEN", {
            message: "Account changes go through the administration API.",
            code: "FORBIDDEN",
          });
        }
        if (ctx.path !== "/sign-in/email") {
          return;
        }
        const email = String(ctx.body?.email ?? "")
          .trim()
          .toLowerCase();
        if (!email) {
          return;
        }
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
          return;
        }
        const now = new Date();
        if (!user.active || isLocked({ failedAttempts: user.failedAttempts, lockedUntil: user.lockedUntil }, now)) {
          throw new APIError("UNAUTHORIZED", {
            message: "Invalid credentials.",
            code: "INVALID_CREDENTIALS",
          });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") {
          return;
        }
        const email = String(ctx.body?.email ?? "")
          .trim()
          .toLowerCase();
        if (!email) {
          return;
        }
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
          return;
        }
        const now = new Date();
        if (ctx.context.newSession) {
          const cleared = clearedLoginFailures();
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedAttempts: cleared.failedAttempts,
              lockedUntil: cleared.lockedUntil,
              lastLoginAt: now,
            },
          });
          return;
        }
        const next = nextFailedLogin(
          { failedAttempts: user.failedAttempts, lockedUntil: user.lockedUntil },
          now,
        );
        await prisma.user.update({
          where: { id: user.id },
          data: {
            failedAttempts: next.failedAttempts,
            lockedUntil: next.lockedUntil,
          },
        });
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let authSingleton: Auth | undefined;

export function getAuth(): Auth {
  authSingleton ??= createAuth();
  return authSingleton;
}

/** Eager singleton for frameworks that need a concrete auth object (e.g. toNextJsHandler). */
export function auth(): Auth {
  return getAuth();
}
