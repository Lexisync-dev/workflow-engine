import type {
  AttemptState,
  RunEvent,
  RunState,
  RunStatus,
} from "@workflow/fsm";
import type { Outputs, WorkflowNode } from "./plan";

export interface RunRecord extends RunState {
  id: string;
  versionId: string;
  input: unknown;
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
  /** Outputs inherited from a failed run of the same immutable version. */
  retry?: { nodeKey: string; attempts: readonly AttemptRecord[] };
  /** Present only when the store fenced an expired owner under the run lock. */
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

// Serialize callbacks per run and commit their writes together or roll them back.
export interface ExecutionStore<R extends RunRecord = RunRecord> {
  create(run: Omit<RunRecord, "id">): Promise<R>;
  withRun<T>(
    id: string,
    work: (tx: RunTransaction<R>) => Promise<T>,
    purpose?: "claim",
  ): Promise<T>;
}
