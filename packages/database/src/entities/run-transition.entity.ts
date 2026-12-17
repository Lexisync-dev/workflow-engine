import { type RunEvent, type RunStatus, runStatuses } from "@workflow/fsm";
import {
  Check,
  Column,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from "typeorm";
import { WorkflowRunEntity } from "./workflow-run.entity";

@Entity("workflow_run_transitions")
@Index("run_transition_history", ["runId", "sequence"], { unique: true })
@Check("from_status <> to_status")
@Check("btrim(event) <> ''")
@Check("jsonb_typeof(metadata) = 'object'")
export class WorkflowRunTransitionEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("bigint")
  @Generated("increment")
  sequence!: string;
  @Column("uuid", { name: "run_id" }) runId!: string;
  @ManyToOne(() => WorkflowRunEntity, { nullable: false, onDelete: "CASCADE" })
  @JoinColumn({ name: "run_id" })
  run!: Relation<WorkflowRunEntity>;
  @Column("enum", {
    name: "from_status",
    enum: [...runStatuses],
    enumName: "run_status",
  })
  fromStatus!: RunStatus;
  @Column("enum", {
    name: "to_status",
    enum: [...runStatuses],
    enumName: "run_status",
  })
  toStatus!: RunStatus;
  @Column("varchar", { length: 64 }) event!: RunEvent;
  @Column("jsonb", { default: () => "'{}'::jsonb" })
  metadata!: Record<string, unknown>;
  @Column("timestamptz", {
    name: "created_at",
    default: () => "clock_timestamp()",
  })
  createdAt!: Date;
}
