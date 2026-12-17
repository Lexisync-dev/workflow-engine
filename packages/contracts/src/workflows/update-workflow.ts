import { z } from "zod";
import { name, WorkflowInputSchema } from "./create-workflow";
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
