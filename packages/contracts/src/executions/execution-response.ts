import type {
  AttemptStatus,
  Json,
  JsonObject,
  Outputs,
  PlaygroundKind,
  RunStatus,
} from "@workflow/types";
import type { CursorPage } from "../common/pagination";
export interface PlaygroundResult {
  executionId?: string;
  status: RunStatus;
  wait?: {
    breakpoint?: boolean;
    failure?: boolean;
    nodeKey: string;
    resumeAt: string;
  };
  durationMs: number;
  events: RunStatus[];
  attempts: {
    nodeKey: string;
    handled?: boolean;
    status: AttemptStatus;
    output: Outputs | null;
  }[];
  output: Record<string, Outputs> | null;
  errorMessage: string | null;
}

export interface RunSummary {
  errorOf?: string;
  rerunOf: string | null;
  retryOf: string | null;
  retryNode: string | null;
  id: string;
  versionNo: number;
  status: RunStatus;
  wait?: {
    breakpoint?: boolean;
    failure?: boolean;
    nodeKey: string;
    resumeAt: string;
  };
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}
export interface RunPage extends CursorPage {
  runs: RunSummary[];
}
export interface NodeHistory {
  reusedFrom: string | null;
  id: string;
  label: string;
  kind: PlaygroundKind;
  itemCounts?: { matched: number; excluded: number };
  joinCounts?: { pairs: number; unmatchedLeft: number; unmatchedRight: number };
  appendCounts?: { collections: number; items: number };
  summaryCounts?: { input: number; output: number };
  loopProgress?: {
    completed: number;
    total: number;
    processed: number;
    items: number;
  };
  matchedPorts?: { id: string; label: string }[];
  inputs: {
    source: string | null;
    sourcePort: string;
    targetPort?: string;
    value: Json;
  }[];
  attempts: {
    attempt: number;
    status: AttemptStatus;
    startedAt: string;
    finishedAt: string | null;
    output: Outputs | null;
    errorMessage: string | null;
  }[];
}
export interface RunDetail extends RunSummary {
  input: JsonObject;
  failedNode: string | null;
  errorMessage: string | null;
  nodes: NodeHistory[];
}

export interface ExecutionFilters {
  workflowId?: string;
  status?: RunStatus;
  from?: string;
  until?: string;
  before?: string;
}
export interface WorkspaceRun extends RunSummary {
  workflowId: string;
  workflowName: string;
  versionId: string;
}
export interface WorkspaceRunPage extends CursorPage {
  runs: WorkspaceRun[];
}
export interface Delivery {
  id: string;
  kind: "Webhook" | "Schedule" | "Error";
  status: RunStatus;
  queuedAt: string;
  version: number;
}
export interface RunAnalytics {
  days: {
    day: string;
    total: number;
    succeeded: number;
    failed: number;
    cancelled: number;
    duration: number | null;
  }[];
  workflows: { name: string; id: string; total: number; failed: number }[];
  nodes: { kind: string; duration: number; attempts: number; failed: number }[];
}
