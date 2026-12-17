import type { Timing } from "./run";
import type { AttemptStatus } from "./status";
export interface AttemptState extends Timing {
  status: AttemptStatus;
  startedAt: Date;
}
