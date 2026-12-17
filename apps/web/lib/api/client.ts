import type { ApiError } from "@workflow/contracts";
import { headers } from "next/headers";
import { authorization } from "./authorization";
import { apiError, unavailable } from "./errors";
export async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T | ApiError> {
  try {
    const token = authorization((await headers()).get("authorization"));
    const response = await fetch(
      new URL(
        `/playground/${path}`,
        process.env.API_URL ?? "http://127.0.0.1:3001",
      ),
      {
        method,
        cache: "no-store",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: token } : {}),
        },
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
