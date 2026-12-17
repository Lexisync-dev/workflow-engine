import type {
  AttemptStatus,
  Json,
  JsonObject,
  Outputs,
  PlaygroundGraph,
  PlaygroundKind,
  PlaygroundNode,
  RunStatus,
} from "@workflow/types";

export type {
  PlaygroundEdge,
  PlaygroundGraph,
  PlaygroundKind,
  PlaygroundNode,
} from "@workflow/types";
export interface HealthResponse {
  status: "ok";
}

export interface WorkflowInput {
  name: string;
  description?: string;
  steps?: string[];
}

export interface Workflow extends Required<WorkflowInput> {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlaygroundResult {
  status: RunStatus;
  durationMs: number;
  events: RunStatus[];
  attempts: {
    nodeKey: string;
    status: AttemptStatus;
    output: Outputs | null;
  }[];
  output: Record<string, Outputs> | null;
  errorMessage: string | null;
}

export interface PlaygroundDraft extends PlaygroundGraph {
  name: string;
  nodes: (PlaygroundNode & { label: string; x: number; y: number })[];
}
export interface PlaygroundVersion {
  id: string;
  name: string;
  revision: number;
  versionId: string;
  versionNo: number;
  published: boolean;
}
export type PlaygroundEntry = Pick<PlaygroundVersion, "id" | "name">;
export interface SavedPlayground extends PlaygroundVersion, PlaygroundDraft {
  runId: string | null;
}

export interface RunSummary {
  rerunOf: string | null;
  retryOf: string | null;
  retryNode: string | null;
  id: string;
  versionNo: number;
  status: RunStatus;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}
export interface RunPage {
  runs: RunSummary[];
  next: string | null;
}
export interface NodeHistory {
  reusedFrom: string | null;
  id: string;
  label: string;
  kind: PlaygroundKind;
  inputs: { source: string | null; sourcePort: string; value: Json }[];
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
