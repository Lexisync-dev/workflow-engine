import type { ApiError } from "@workflow/contracts";
import { apiError, unavailable } from "./errors";
export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T | ApiError> {
  try {
    const response = await fetch(
      new URL(
        `/playground/${path}`,
        process.env.API_URL ?? "http://127.0.0.1:3001",
      ),
      {
        method,
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.ok) return await response.json();
    return await apiError(response);
  } catch {}
  return unavailable;
}

export function key(id: string) {
  return typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id) ? id : "invalid";
}
