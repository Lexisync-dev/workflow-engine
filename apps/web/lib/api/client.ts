import type { ApiError } from "@workflow/contracts";
import axios from "axios";
import { headers } from "next/headers";
import { authorization } from "./authorization";

// Only server actions construct paths. Never store caller credentials in defaults.
const api = axios.create({
  adapter: "fetch",
  fetchOptions: { cache: "no-store", redirect: "error" },
  responseType: "json",
  transitional: { silentJSONParsing: false },
  headers: { "Content-Type": "application/json" },
});

export async function request<T>(
  path: string,
  method: "GET" | "POST" | "PUT" = "GET",
  body?: unknown,
): Promise<T | ApiError> {
  const token = authorization((await headers()).get("authorization"));
  try {
    const response = await api.request<T>({
      url: new URL(
        `/playground/${path}`,
        process.env.API_URL ?? "http://127.0.0.1:3001",
      ).href,
      method,
      signal: AbortSignal.timeout(15000),
      headers: token ? { Authorization: token } : {},
      data: body,
    });
    if (response.data != null && response.data !== "") return response.data;
  } catch (error) {
    // Never return Axios errors or their request config across the server boundary.
    if (axios.isAxiosError(error)) {
      const response = error.response;
      if (
        response &&
        response.status >= 400 &&
        response.status < 500 &&
        typeof response.data?.message === "string"
      )
        return { error: response.data.message };
    }
  }
  return {
    error:
      method === "GET"
        ? "Could not load workflow data. Check the API connection."
        : "Could not confirm the operation. Reopen the workflow before trying again.",
  };
}
