import { z } from "zod";
export const ScheduleActionSchema = z.strictObject({
  action: z.enum(["activate", "deactivate"]),
  revision: z.int().positive(),
  activeVersionId: z.uuid().nullable(),
});
export type ScheduleAction = z.infer<typeof ScheduleActionSchema>;
export interface ScheduleStatus {
  activeVersionId: string | null;
  activeVersionNo: number | null;
  nextAt: string | null;
  lastScheduledAt: string | null;
  lastRunId: string | null;
  lastStartedAt: string | null;
}
