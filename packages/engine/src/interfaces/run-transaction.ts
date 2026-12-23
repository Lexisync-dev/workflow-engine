import type {
  AttemptState,
  RunEvent,
  RunState,
  RunStatus,
} from "@workflow/fsm";
import type { Outputs, WorkflowNode } from "./node-context";

export interface RunRecord extends RunState {
  id: string;
  versionId: string;
  input: unknown;
  resumeAt?: Date | null;
  waitNode?: string | null;
  breakpoints?: string[];
  stepPending?: boolean;
  debugPolicy?: {
    field?: string;
    equals?: string;
    onFailure?: boolean;
    failed?: { nodeKey: string; message: string; code?: string };
  } | null;
  output: Record<string, Outputs> | null;
  errorMessage: string | null;
}

export interface AttemptRecord extends AttemptState {
  runId: string;
  versionId: string;
  nodeKey: string;
  attempt: number;
  output: Outputs | null;
  errorMessage: string | null;
}
export interface RunChange {
  runId: string;
  fromStatus: RunStatus;
  toStatus: RunStatus;
  event: RunEvent;
  createdAt: Date;
  metadata: Record<string, unknown>;
}

export interface RunTransaction<R extends RunRecord> {
  run: R;
  /** Database clock sampled under the run lock. */
  lockedAt?: Date;
  resuming?: boolean;
  /** Outputs inherited from a failed run of the same immutable version. */
  retry?: { nodeKey: string; attempts: readonly AttemptRecord[] };
  /** Saved attempts for a due wait or an expired lease, loaded under the run lock. */
  recovery?: {
    attempts: AttemptRecord[];
    exhausted: boolean;
    replayableKinds: ReadonlySet<string>;
  };
  nodes(): Promise<readonly WorkflowNode[]>;
  saveRun(change: RunChange): Promise<void>;
  saveAttempt(attempt: AttemptRecord): Promise<void>;
  activeAttempts(): Promise<AttemptRecord[]>;
}
