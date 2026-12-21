import { Column, Entity, PrimaryColumn } from "typeorm";
@Entity("workflow_schedules")
export class WorkflowScheduleEntity {
  @PrimaryColumn("text", { name: "workflow_id" }) workflowId!: string;
  @Column("uuid", { name: "active_version_id", nullable: true })
  activeVersionId!: string | null;
  @Column("timestamptz", { name: "next_at", nullable: true })
  nextAt!: Date | null;
}
@Entity("workflow_schedule_occurrences")
export class ScheduleOccurrenceEntity {
  @PrimaryColumn("text", { name: "workflow_id" }) workflowId!: string;
  @PrimaryColumn("timestamptz", { name: "scheduled_at" }) scheduledAt!: Date;
  @Column("uuid", { name: "run_id", unique: true }) runId!: string;
  @Column("timestamptz", { name: "dispatched_at", nullable: true })
  dispatchedAt!: Date | null;
}
