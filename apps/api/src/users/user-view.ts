export const userInclude = {
  role: true,
} as const;

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roleId: string;
  failedAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  role: { id: string; name: string };
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  role: { id: string; name: string };
  failedAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
};

export function presentUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    active: user.active,
    role: { id: user.role.id, name: user.role.name },
    failedAttempts: user.failedAttempts,
    lockedUntil: user.lockedUntil?.toISOString() ?? null,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}

export function auditUser(user: UserRecord): PublicUser {
  return presentUser(user);
}
