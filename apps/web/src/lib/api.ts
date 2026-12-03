import { messageFromPayload } from "./messages";

export type ApiResult<T> = {
  ok: boolean;
  status: number;
  payload: T | null;
  error: string | null;
};

async function csrfHeaders(): Promise<{ cookieReady: true; token: string }> {
  const csrfResponse = await fetch("/api/v1/auth/csrf", { credentials: "include" });
  const csrfPayload = (await csrfResponse.json()) as { csrfToken?: string };
  return { cookieReady: true, token: csrfPayload.csrfToken ?? "" };
}

export async function mutate<T>(path: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  const csrf = await csrfHeaders();
  const response = await fetch(path, {
    method,
    credentials: "include",
    headers: {
      "content-type": "application/json",
      "x-csrf-token": csrf.token,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json()) as T;
  return {
    ok: response.ok,
    status: response.status,
    payload,
    error: response.ok ? null : messageFromPayload(payload),
  };
}

export async function mutateForm<T>(path: string, method: string, body: FormData): Promise<ApiResult<T>> {
  const csrf = await csrfHeaders();
  const response = await fetch(path, {
    method,
    credentials: "include",
    headers: {
      "x-csrf-token": csrf.token,
    },
    body,
  });
  const payload = (await response.json()) as T;
  return {
    ok: response.ok,
    status: response.status,
    payload,
    error: response.ok ? null : messageFromPayload(payload),
  };
}
