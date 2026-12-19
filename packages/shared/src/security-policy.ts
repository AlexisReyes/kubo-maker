export const PASSWORD_MIN_LENGTH = 10;
export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const SESSION_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_REFRESH_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export const PERMISSION_USERS_MANAGE = "users.manage";
export const PERMISSION_AUDIT_READ = "audit.read";
export const PERMISSION_CATALOG_READ = "catalog.read";
export const PERMISSION_CATALOG_MANAGE = "catalog.manage";
export const PERMISSION_CUSTOMERS_READ = "customers.read";
export const PERMISSION_CUSTOMERS_MANAGE = "customers.manage";
export const PERMISSION_INVENTORY_READ = "inventory.read";
export const PERMISSION_INVENTORY_MANAGE = "inventory.manage";
export const PERMISSION_COSTS_READ = "costs.read";
export const PERMISSION_COSTS_CALCULATE = "costs.calculate";
export const PERMISSION_COSTS_MANAGE = "costs.manage";
export const PERMISSION_QUOTES_READ = "quotes.read";
export const PERMISSION_QUOTES_MANAGE = "quotes.manage";
export const PERMISSION_ORDERS_READ = "orders.read";
export const PERMISSION_PAYMENTS_READ = "payments.read";
export const PERMISSION_PAYMENTS_MANAGE = "payments.manage";
export const PERMISSION_DISCOUNTS_APPLY = "discounts.apply";
export const PERMISSION_PRODUCTION_READ = "production.read";
export const PERMISSION_PRODUCTION_MANAGE = "production.manage";
export const PERMISSION_FINISHED_INVENTORY_READ = "finished_inventory.read";
export const PERMISSION_FINISHED_INVENTORY_MANAGE = "finished_inventory.manage";
export const PERMISSION_DELIVERIES_READ = "deliveries.read";
export const PERMISSION_DELIVERIES_MANAGE = "deliveries.manage";

export const ROLE_ADMINISTRATOR = "Administrador";
export const ROLE_SALES = "Ventas";
export const ROLE_PRODUCTION = "Producción";

export const PRODUCT_TYPE_STANDARD = "STANDARD";
export const PRODUCT_TYPE_CUSTOM = "CUSTOM";
export const PRODUCT_TYPES = [PRODUCT_TYPE_STANDARD, PRODUCT_TYPE_CUSTOM] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export type LockState = {
  failedAttempts: number;
  lockedUntil: Date | null;
};

export function passwordMeetsPolicy(password: string): boolean {
  return password.length >= PASSWORD_MIN_LENGTH;
}

export function isLocked(state: LockState, now: Date): boolean {
  return state.lockedUntil !== null && state.lockedUntil.getTime() > now.getTime();
}

export function nextFailedLogin(state: LockState, now: Date): LockState {
  if (isLocked(state, now)) {
    return {
      failedAttempts: state.failedAttempts,
      lockedUntil: state.lockedUntil,
    };
  }

  const previousLockExpired = state.lockedUntil !== null;
  const failedAttempts = (previousLockExpired ? 0 : state.failedAttempts) + 1;
  if (failedAttempts >= LOCKOUT_THRESHOLD) {
    return {
      failedAttempts,
      lockedUntil: new Date(now.getTime() + LOCKOUT_DURATION_MS),
    };
  }

  return { failedAttempts, lockedUntil: null };
}

export function clearedLoginFailures(): LockState {
  return { failedAttempts: 0, lockedUntil: null };
}

export function isSessionIdle(lastActivityAt: Date, now: Date): boolean {
  return now.getTime() - lastActivityAt.getTime() >= SESSION_IDLE_MS;
}

export function hasPermission(permissions: readonly string[], permission: string): boolean {
  return permissions.includes(permission);
}

export const EXAMPLE_BETTER_AUTH_SECRET = "replace-with-at-least-32-random-characters";
export const EXAMPLE_DEPLOYMENT_BETTER_AUTH_SECRET = "REPLACE_WITH_AT_LEAST_32_RANDOM_CHARACTERS";
export const LOCAL_DATABASE_PASSWORD = "kubo_maker_local_only";

const FORBIDDEN_BETTER_AUTH_SECRETS = new Set([
  EXAMPLE_BETTER_AUTH_SECRET,
  EXAMPLE_DEPLOYMENT_BETTER_AUTH_SECRET,
]);

export type ProductionConfigInput = {
  nodeEnv?: string;
  cookieSecure?: string;
  betterAuthUrl?: string;
  betterAuthSecret?: string;
  databaseUrl?: string;
  storageDir?: string;
  webOrigins?: string;
  apiListenHost?: string;
};

export type SecurityHeaders = {
  "X-Content-Type-Options": string;
  "Referrer-Policy": string;
  "X-Frame-Options": string;
  "Strict-Transport-Security"?: string;
};

function originHostIsLocal(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return true;
  }
}

export function assertProductionConfig(env: ProductionConfigInput): void {
  if (env.nodeEnv !== "production") {
    return;
  }

  const failures: string[] = [];

  if (env.cookieSecure !== "true") {
    failures.push("COOKIE_SECURE must be true");
  }

  if (!env.betterAuthUrl?.startsWith("https://") || originHostIsLocal(env.betterAuthUrl)) {
    failures.push("BETTER_AUTH_URL must use a non-local https:// origin");
  }

  const secret = env.betterAuthSecret?.trim() ?? "";
  if (secret.length < 32 || FORBIDDEN_BETTER_AUTH_SECRETS.has(secret)) {
    failures.push("BETTER_AUTH_SECRET must be a non-example secret of at least 32 characters");
  }

  if (!env.databaseUrl?.trim() || env.databaseUrl.includes(LOCAL_DATABASE_PASSWORD)) {
    failures.push("DATABASE_URL must not use the local development password");
  }

  const storageDir = env.storageDir?.trim() ?? "";
  if (!storageDir.startsWith("/") || storageDir === "/tmp" || storageDir.startsWith("/tmp/")) {
    failures.push("KUBO_STORAGE_DIR must be an absolute path outside /tmp");
  }

  const origins = (env.webOrigins ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  if (origins.length === 0 || origins.some(originHostIsLocal)) {
    failures.push("WEB_ORIGINS must list non-local HTTPS origins");
  } else if (origins.some((origin) => !origin.startsWith("https://"))) {
    failures.push("WEB_ORIGINS must list non-local HTTPS origins");
  }

  if (env.apiListenHost !== "127.0.0.1") {
    failures.push("API_LISTEN_HOST must be 127.0.0.1");
  }

  if (failures.length > 0) {
    throw new Error(`Unsafe production configuration: ${failures.join("; ")}`);
  }
}

export function productionSecurityHeaders(nodeEnv = process.env.NODE_ENV): SecurityHeaders {
  const headers: SecurityHeaders = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
  };
  if (nodeEnv === "production") {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}
