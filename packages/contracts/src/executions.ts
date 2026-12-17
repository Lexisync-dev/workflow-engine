import type {
  AttemptStatus,
  Json,
  JsonObject,
  Outputs,
  PlaygroundKind,
  RunStatus,
} from "@workflow/types";
import { z } from "zod";
export const RerunSchema = z.strictObject({
  input: z
    .custom<JsonObject>(
      (value) => !!value && typeof value === "object" && !Array.isArray(value),
      "Enter a JSON object.",
    )
    .optional(),
});
export type RerunRequest = z.infer<typeof RerunSchema>;
export interface DispatchResponse {
  runId: string;
  dispatched: boolean;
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
