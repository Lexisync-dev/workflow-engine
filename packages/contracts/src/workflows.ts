import type { PlaygroundGraph, PlaygroundNode } from "@workflow/types";
import { z } from "zod";

const name = z.string().max(120).trim().min(1);
export const WorkflowInputSchema = z.strictObject({
  name,
  description: z.string().max(1000).trim().optional(),
  steps: z.array(z.string().max(4000).trim().min(1)).max(50).optional(),
});
export type WorkflowInput = z.infer<typeof WorkflowInputSchema>;
export const WorkflowPatchSchema = WorkflowInputSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
);
export const DraftMetadataSchema = z.object({
  name,
  nodes: z
    .array(
      z.object({
        label: z.string().max(120),
        x: z.number().min(-1e7).max(1e7),
        y: z.number().min(-1e7).max(1e7),
      }),
    )
    .max(40),
});
export const RevisionSchema = z.object({
  revision: z.number().int().positive(),
});
export type Revision = z.infer<typeof RevisionSchema>;
export interface Workflow extends Required<WorkflowInput> {
  id: string;
  createdAt: string;
  updatedAt: string;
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
