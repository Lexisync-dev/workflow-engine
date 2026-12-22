import type {
  CanvasAnnotation,
  RunId,
  WorkflowDefinition,
  WorkflowIdentity,
  WorkflowVersion,
} from "@workflow/types";
export interface PlaygroundDraft extends WorkflowDefinition {
  name: string;
  annotations?: CanvasAnnotation[];
}
export type PlaygroundVersion = WorkflowVersion;
export type PlaygroundEntry = WorkflowIdentity;
export interface SavedPlayground extends PlaygroundVersion, PlaygroundDraft {
  runId: RunId | null;
}

export interface WorkflowHistory {
  current: PlaygroundVersion;
  versions: {
    id: string;
    versionNo: number;
    createdAt: string;
    publishedAt: string | null;
  }[];
}
