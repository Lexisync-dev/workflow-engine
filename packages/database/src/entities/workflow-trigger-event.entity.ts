import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";
@Entity("workflow_trigger_events")
export class WorkflowTriggerEventEntity {
  @PrimaryColumn("uuid", { name: "trigger_id" }) triggerId!: string;
  @PrimaryColumn("text", { name: "event_id" }) eventId!: string;
  @Column("uuid", { name: "run_id", unique: true }) runId!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
