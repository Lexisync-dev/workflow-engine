export type { WorkflowOrganization } from "@workflow/types";

import type {
  CanvasAnnotation,
  RunId,
  WorkflowDefinition,
  WorkflowIdentity,
  WorkflowOrganization,
  WorkflowVersion,
} from "@workflow/types";
export interface PlaygroundDraft extends WorkflowDefinition {
  name: string;
  annotations?: CanvasAnnotation[];
}
export type PlaygroundVersion = WorkflowVersion;
export interface PlaygroundEntry extends WorkflowIdentity {
  organization: WorkflowOrganization | null;
  updatedAt: string;
  revision: number;
  versionNo: number;
  published: boolean;
  activeVersionNo: number | null;
  trigger: "manual" | "webhook" | "schedule" | "errorTrigger" | null;
}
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
