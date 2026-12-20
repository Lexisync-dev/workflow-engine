import { QueryClient } from "@tanstack/react-query";
import type { ApiError } from "@workflow/contracts";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false, networkMode: "always", gcTime: 0 },
    },
  });
}

export class ApiRequestError extends Error {}

export async function unwrap<T extends object>(
  response: Promise<T | ApiError>,
): Promise<T> {
  const data = await response;
  if ("error" in data) throw new ApiRequestError(data.error);
  return data;
}

export function apiMessage(error: unknown, fallback: string) {
  return error instanceof ApiRequestError ? error.message : fallback;
}
