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

export type PlaygroundKind =
  "manual" | "set" | "math" | "condition" | "merge" | "output";

export interface PlaygroundNode {
  id: string;
  kind: PlaygroundKind;
  config: Record<string, string>;
}
export interface PlaygroundEdge {
  source: string;
  target: string;
  sourcePort: string;
}
export interface PlaygroundGraph {
  nodes: PlaygroundNode[];
  edges: PlaygroundEdge[];
}
export interface PlaygroundResult {
  status: string;
  durationMs: number;
  events: string[];
  attempts: { nodeKey: string; status: string; output: unknown }[];
  output: unknown;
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
  status: string;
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
  inputs: { source: string | null; sourcePort: string; value: unknown }[];
  attempts: {
    attempt: number;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    output: unknown;
    errorMessage: string | null;
  }[];
}
export interface RunDetail extends RunSummary {
  input: Record<string, unknown>;
  failedNode: string | null;
  errorMessage: string | null;
  nodes: NodeHistory[];
}
