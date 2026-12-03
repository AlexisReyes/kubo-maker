import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type SessionProfile = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  role: { id: string; name: string };
  permissions: string[];
  failedAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
};

const apiUrl = process.env.API_URL ?? "http://127.0.0.1:4000";

async function cookieHeader(): Promise<string> {
  return (await cookies()).toString();
}

export async function readSession(): Promise<SessionProfile | null> {
  const header = await cookieHeader();
  if (!header) {
    return null;
  }
  const response = await fetch(`${apiUrl}/api/v1/auth/me`, {
    headers: { cookie: header },
    cache: "no-store",
  });
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as SessionProfile;
}

export async function requireSession(): Promise<SessionProfile> {
  const session = await readSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function apiGet<T>(path: string): Promise<T | null> {
  const response = await fetch(`${apiUrl}/api/v1${path}`, {
    headers: { cookie: await cookieHeader() },
    cache: "no-store",
  });
  if (response.status === 401) {
    redirect("/login");
  }
  if (response.status === 403) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Request to ${path} failed.`);
  }
  return (await response.json()) as T;
}
