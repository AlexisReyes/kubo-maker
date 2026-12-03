import { safeEqual } from "./tokens";

export type CookieResponse = {
  setHeader(name: string, value: string | readonly string[]): void;
  append(name: string, value: string): void;
};

export const CSRF_COOKIE = "kubo_csrf";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24;

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) {
    return cookies;
  }
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (name && !(name in cookies)) {
      cookies[name] = decodeURIComponent(value);
    }
  }
  return cookies;
}

export function allowedOrigins(): string[] {
  const configured =
    process.env.WEB_ORIGINS ?? process.env.WEB_ORIGIN ?? "http://127.0.0.1:3000,http://localhost:3000";
  return configured
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter((origin) => origin.length > 0);
}

export function cookiesAreSecure(): boolean {
  return process.env.COOKIE_SECURE === "true";
}

function serializeCookie(
  name: string,
  value: string,
  options: { httpOnly: boolean; maxAge: number },
): string {
  const segments = [`${name}=${encodeURIComponent(value)}`, "Path=/", "SameSite=Lax", `Max-Age=${options.maxAge}`];
  if (options.httpOnly) {
    segments.push("HttpOnly");
  }
  if (cookiesAreSecure()) {
    segments.push("Secure");
  }
  return segments.join("; ");
}

export function appendCookie(response: CookieResponse, name: string, value: string, httpOnly: boolean): void {
  response.append("Set-Cookie", serializeCookie(name, value, { httpOnly, maxAge: COOKIE_MAX_AGE_SECONDS }));
}

export function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export function csrfMatches(header: string | undefined, cookie: string | undefined): boolean {
  if (!header || !cookie) {
    return false;
  }
  return safeEqual(header, cookie);
}
