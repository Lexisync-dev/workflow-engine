export const workflowKeys = {
  credentials: ["credentials"] as const,
  targets: ["http-targets"] as const,
  dependencies: ["dependencies"] as const,
  list: ["workflows"] as const,
  result: (runId: string | null) => ["run-result", runId] as const,
  history: (workflowId: string) => ["history", workflowId] as const,
  detail: (workflowId: string, runId: string) =>
    ["run", workflowId, runId] as const,
  diagnostic: (workflowId: string, runId: string, kind: string) =>
    ["run", workflowId, runId, kind] as const,
};
