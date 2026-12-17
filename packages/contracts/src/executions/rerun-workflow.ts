import type { JsonObject } from "@workflow/types";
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
