import { messageFromPayload } from "./messages";

export type ApiResult<T> = {
  ok: boolean;
  status: number;
  payload: T | null;
  error: string | null;
};

export async function mutate<T>(path: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  const csrfResponse = await fetch("/api/v1/auth/csrf", { credentials: "include" });
  const csrfPayload = (await csrfResponse.json()) as { csrfToken?: string };
  const response = await fetch(path, {
    method,
    credentials: "include",
    headers: {
      "content-type": "application/json",
      "x-csrf-token": csrfPayload.csrfToken ?? "",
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
