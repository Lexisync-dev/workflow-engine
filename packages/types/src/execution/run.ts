import type { RunStatus } from "./status";
export interface Timing {
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface RunState extends Timing {
  status: RunStatus;
  queuedAt: Date;
}
