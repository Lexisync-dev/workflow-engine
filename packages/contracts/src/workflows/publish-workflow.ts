import { z } from "zod";
export const RevisionSchema = z.object({
  revision: z.number().int().positive(),
});
export type Revision = z.infer<typeof RevisionSchema>;
