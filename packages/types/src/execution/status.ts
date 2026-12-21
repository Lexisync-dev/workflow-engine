export const runStatuses = Object.freeze([
  "queued",
  "running",
  "waiting",
  "succeeded",
  "failed",
  "cancelled",
] as const);

export type RunStatus = (typeof runStatuses)[number];
export type AttemptStatus = Exclude<RunStatus, "queued" | "waiting">;
export const RUN_STATUSES = runStatuses;
