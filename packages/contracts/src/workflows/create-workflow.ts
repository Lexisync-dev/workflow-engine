import { z } from "zod";
export const name = z.string().max(120).trim().min(1);
export const WorkflowInputSchema = z.strictObject({
  name,
  description: z.string().max(1000).trim().optional(),
  steps: z.array(z.string().max(4000).trim().min(1)).max(50).optional(),
});
export type WorkflowInput = z.infer<typeof WorkflowInputSchema>;
export { WorkflowInputSchema as CreateWorkflowSchema };
export type CreateWorkflowRequest = WorkflowInput;
