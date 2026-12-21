import { z } from "zod";
import { CanvasAnnotationsSchema } from "./annotations";
export const name = z.string().max(120).trim().min(1);
export const CreateWorkflowSchema = z.strictObject({
  name,
  annotations: CanvasAnnotationsSchema.optional(),
  nodes: z
    .array(
      z.strictObject({
        id: z.string(),
        kind: z.string(),
        label: z.string(),
        x: z.number(),
        y: z.number(),
        config: z.record(z.string(), z.string()),
      }),
    )
    .max(40),
  edges: z
    .array(
      z.strictObject({
        source: z.string(),
        target: z.string(),
        sourcePort: z.string(),
        targetPort: z.string().max(64).optional(),
      }),
    )
    .max(80),
});
export type CreateWorkflowRequest = z.infer<typeof CreateWorkflowSchema>;
