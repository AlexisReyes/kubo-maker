import { passwordMeetsPolicy } from "@kubo-maker/shared";
import { apiError } from "./api-error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseEmail(value: unknown): string {
  if (typeof value !== "string") {
    throw apiError("bad_request", "validation", "Email is invalid.");
  }
  const email = value.trim().toLowerCase();
  if (email.length > 255 || !EMAIL_PATTERN.test(email)) {
    throw apiError("bad_request", "validation", "Email is invalid.");
  }
  return email;
}

export function parseName(value: unknown): string {
  if (typeof value !== "string") {
    throw apiError("bad_request", "validation", "Name is invalid.");
  }
  const name = value.trim();
  if (name.length < 1 || name.length > 150) {
    throw apiError("bad_request", "validation", "Name is invalid.");
  }
  return name;
}

export function parsePassword(value: unknown): string {
  if (typeof value !== "string" || !passwordMeetsPolicy(value)) {
    throw apiError("bad_request", "password_policy", "Password must be at least 10 characters.");
  }
  return value;
}

export function parseUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw apiError("bad_request", "validation", `${label} is invalid.`);
  }
  return value;
}

export function parseCreateUser(body: unknown): {
  name: string;
  email: string;
  password: string;
  roleId: string;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "User data is invalid.");
  }
  return {
    name: parseName(body.name),
    email: parseEmail(body.email),
    password: parsePassword(body.password),
    roleId: parseUuid(body.roleId, "Role"),
  };
}

export function parseUpdateUser(body: unknown): {
  name?: string;
  email?: string;
  roleId?: string;
  password?: string;
} {
  if (!isRecord(body)) {
    throw apiError("bad_request", "validation", "User data is invalid.");
  }
  const changes: { name?: string; email?: string; roleId?: string; password?: string } = {};
  if ("name" in body) changes.name = parseName(body.name);
  if ("email" in body) changes.email = parseEmail(body.email);
  if ("roleId" in body) changes.roleId = parseUuid(body.roleId, "Role");
  if ("password" in body) changes.password = parsePassword(body.password);
  if (Object.keys(changes).length === 0) {
    throw apiError("bad_request", "validation", "No changes were provided.");
  }
  return changes;
}

export function parseActive(body: unknown): { active: boolean } {
  if (!isRecord(body) || typeof body.active !== "boolean") {
    throw apiError("bad_request", "validation", "Active state is invalid.");
  }
  return { active: body.active };
}
