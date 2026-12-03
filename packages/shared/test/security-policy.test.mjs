import assert from "node:assert/strict";
import test from "node:test";
import {
  LOCKOUT_DURATION_MS,
  LOCKOUT_THRESHOLD,
  PASSWORD_MIN_LENGTH,
  SESSION_IDLE_MS,
  clearedLoginFailures,
  hasPermission,
  isSessionIdle,
  nextFailedLogin,
  passwordMeetsPolicy,
} from "../dist/index.js";

test("password policy requires at least 10 characters", () => {
  assert.equal(PASSWORD_MIN_LENGTH, 10);
  assert.equal(passwordMeetsPolicy("123456789"), false);
  assert.equal(passwordMeetsPolicy("1234567890"), true);
  assert.equal(passwordMeetsPolicy(""), false);
});

test("five failed logins lock the account for 15 minutes and success resets the counter", () => {
  const start = new Date("2026-06-01T12:00:00.000Z");
  let state = { failedAttempts: 0, lockedUntil: null };

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    state = nextFailedLogin(state, start);
    assert.equal(state.failedAttempts, attempt);
    assert.equal(state.lockedUntil, null);
  }

  state = nextFailedLogin(state, start);
  assert.equal(state.failedAttempts, LOCKOUT_THRESHOLD);
  assert.equal(state.lockedUntil?.toISOString(), new Date(start.getTime() + LOCKOUT_DURATION_MS).toISOString());
  assert.equal(LOCKOUT_DURATION_MS, 15 * 60 * 1000);

  const duringLock = nextFailedLogin(state, new Date(start.getTime() + 60 * 1000));
  assert.equal(duringLock.lockedUntil?.toISOString(), state.lockedUntil?.toISOString());
  assert.equal(duringLock.failedAttempts, LOCKOUT_THRESHOLD);

  const afterExpiry = nextFailedLogin(state, new Date(start.getTime() + LOCKOUT_DURATION_MS));
  assert.equal(afterExpiry.failedAttempts, 1);
  assert.equal(afterExpiry.lockedUntil, null);

  const cleared = clearedLoginFailures();
  assert.equal(cleared.failedAttempts, 0);
  assert.equal(cleared.lockedUntil, null);
});

test("a session expires at 30 minutes of inactivity", () => {
  const lastActivity = new Date("2026-06-01T12:00:00.000Z");
  assert.equal(SESSION_IDLE_MS, 30 * 60 * 1000);
  assert.equal(isSessionIdle(lastActivity, new Date(lastActivity.getTime() + SESSION_IDLE_MS - 1)), false);
  assert.equal(isSessionIdle(lastActivity, new Date(lastActivity.getTime() + SESSION_IDLE_MS)), true);
});

test("permission checks use the permission key rather than the role name", () => {
  assert.equal(hasPermission(["users.manage"], "users.manage"), true);
  assert.equal(hasPermission(["audit.read"], "users.manage"), false);
  assert.equal(hasPermission([], "users.manage"), false);
});
