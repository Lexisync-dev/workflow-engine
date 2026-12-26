"use client";
import { dependencies, listHttpTargets, listWorkflows } from "../api/actions";
import { listCredentials } from "../api/credentials";
import { workflowKeys } from "./keys";
import { useApiQuery } from "./useApi";

type Options = {
  enabled?: boolean;
  gcTime?: number;
  refetchOnMount?: boolean | "always";
  refetchOnWindowFocus?: boolean;
};
export function useWorkflowList(options?: Options) {
  return useApiQuery(workflowKeys.list, listWorkflows, options);
}
export function useCredentials(options?: Options) {
  return useApiQuery(workflowKeys.credentials, listCredentials, options);
}
export function useHttpTargets(options?: Options) {
  return useApiQuery(workflowKeys.targets, listHttpTargets, options);
}
export function useDependencies(options?: Options) {
  return useApiQuery(workflowKeys.dependencies, dependencies, options);
}
