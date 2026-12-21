import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
@Entity("workflow_triggers")
export class WorkflowTriggerEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("text", { name: "workflow_id", unique: true }) workflowId!: string;
  @Column("uuid", { name: "active_version_id", nullable: true })
  activeVersionId!: string | null;
  @Column("boolean", { default: true }) published!: boolean;
  @Column("uuid", { name: "listener_id", unique: true, nullable: true })
  listenerId!: string | null;
  @Column("integer", { name: "listener_revision", nullable: true })
  listenerRevision!: number | null;
  @Column("timestamptz", { name: "expires_at", nullable: true })
  expiresAt!: Date | null;
  @Column("jsonb", { nullable: true }) sample!: Record<string, unknown> | null;
}
