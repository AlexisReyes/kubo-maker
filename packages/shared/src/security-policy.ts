export const PASSWORD_MIN_LENGTH = 10;
export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
export const SESSION_IDLE_MS = 30 * 60 * 1000;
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
