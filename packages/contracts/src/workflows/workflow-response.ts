import type {
  RunId,
  WorkflowDefinition,
  WorkflowIdentity,
  WorkflowVersion,
} from "@workflow/types";
import type { WorkflowInput } from "./create-workflow";
export interface Workflow extends Required<WorkflowInput> {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlaygroundDraft extends WorkflowDefinition {
  name: string;
}
export type PlaygroundVersion = WorkflowVersion;
export type PlaygroundEntry = WorkflowIdentity;
export interface SavedPlayground extends PlaygroundVersion, PlaygroundDraft {
  runId: RunId | null;
}
