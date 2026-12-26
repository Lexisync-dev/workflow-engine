"use client";

import {
  type QueryKey,
  type UseQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { ApiError } from "@workflow/contracts";
import { unwrap } from "./client";

export function useApiQuery<T extends object, Selected = T>(
  queryKey: QueryKey,
  read: () => Promise<T | ApiError>,
  options?: Omit<UseQueryOptions<T, Error, Selected>, "queryKey" | "queryFn">,
) {
  return useQuery({ ...options, queryKey, queryFn: () => unwrap(read()) });
}

// Keep each action's argument tuple, including its optional parameters.
export function useApiMutation<Args extends unknown[], T extends object>(
  write: (...args: Args) => Promise<T | ApiError>,
  invalidate: readonly QueryKey[] = [],
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: Args) => unwrap(write(...args)),
    retry: false,
    onSuccess: () => {
      for (const queryKey of invalidate)
        void client.invalidateQueries({ queryKey });
    },
  });
}
