/**
 * Thin JSON helpers around `fetch` for the FastAPI endpoints.
 *
 * Every call resolves to the parsed payload (or `null` on network/parse errors)
 * plus the HTTP status, so callers can hand successful payloads straight to
 * `usePortfolio.apply()` and show `data.error` on failures.
 */

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

async function request<T>(
  url: string,
  init?: RequestInit
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, init);
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    console.error(`Request failed: ${url}`, err);
    return { ok: false, status: 0, data: null };
  }
}

export function getJson<T>(url: string): Promise<ApiResult<T>> {
  return request<T>(url);
}

export function sendJson<T>(
  url: string,
  method: "POST" | "PUT" | "DELETE",
  body?: unknown
): Promise<ApiResult<T>> {
  return request<T>(url, {
    method,
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Pulls the human-readable `error` field out of a failed API payload. */
export function apiErrorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "error" in data) {
    const message = (data as { error?: unknown }).error;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return fallback;
}
