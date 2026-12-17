export const runStatuses = Object.freeze([
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const);

export type RunStatus = (typeof runStatuses)[number];
export type AttemptStatus = Exclude<RunStatus, "queued">;
export const RUN_STATUSES = runStatuses;
