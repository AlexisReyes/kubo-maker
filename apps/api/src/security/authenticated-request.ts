export type AuthenticatedUser = {
  id: string;
  sessionId: string;
  name: string;
  email: string;
  active: boolean;
  role: { id: string; name: string };
  permissions: string[];
  failedAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
};

export type AuthenticatedRequest = {
  headers: { cookie?: string };
  user?: AuthenticatedUser;
};
