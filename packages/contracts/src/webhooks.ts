import type { Json } from "@workflow/types";
import { z } from "zod";
export const WebhookActionSchema = z.strictObject({
  action: z.enum(["activate", "deactivate", "listen", "stop"]),
  revision: z.int().positive(),
  activeVersionId: z.uuid().nullable(),
});
export type WebhookAction = z.infer<typeof WebhookActionSchema>;
export interface WebhookStatus {
  liveUrl: string | null;
  activeVersionId: string | null;
  activeVersionNo: number | null;
  testUrl: string | null;
  expiresAt: string | null;
  sample: Json | null;
}
