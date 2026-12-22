import { z } from "zod";
export const TriggerActionSchema = z.strictObject({
  action: z.enum(["activate", "deactivate"]),
  revision: z.int().positive(),
  activeVersionId: z.uuid().nullable(),
});
export const ScheduleActionSchema = TriggerActionSchema;
export type TriggerAction = z.infer<typeof TriggerActionSchema>;
export interface ErrorTriggerStatus {
  activeVersionId: string | null;
  activeVersionNo: number | null;
  sourceWorkflowId: string | null;
}
export type ScheduleAction = z.infer<typeof ScheduleActionSchema>;
export interface ScheduleStatus {
  activeVersionId: string | null;
  activeVersionNo: number | null;
  nextAt: string | null;
  lastScheduledAt: string | null;
  lastRunId: string | null;
  lastStartedAt: string | null;
}
