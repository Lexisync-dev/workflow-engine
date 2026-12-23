import type { Outputs } from "@workflow/engine";
import { type RunStatus, runMachine, runStatuses } from "@workflow/fsm";
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from "typeorm";
import { UserEntity } from "./user.entity";
import { WorkflowVersionEntity } from "./workflow-version.entity";

@Entity("workflow_runs")
@Unique(["id", "versionId"])
@Index("version_history", ["versionId", "queuedAt"])
@Index("pending_runs", ["queuedAt", "id"], { where: "status = 'queued'" })
@Index("expiring_worker_runs", ["leaseUntil", "id"], {
  where: "lease_until IS NOT NULL",
})
@Index("due_waits", ["resumeAt", "id"], { where: "resume_at IS NOT NULL" })
@Check("wait_deadline", "(status::text='waiting')=(resume_at IS NOT NULL)")
@Check(
  "wait_checkpoint",
  "(resume_at IS NULL OR wait_node IS NOT NULL) AND (wait_node IS NULL OR status::text IN ('waiting','running'))",
)
@Check("recovery_count >= 0")
@Check("published")
@Check("started_at >= queued_at")
@Check("finished_at >= coalesce(started_at, queued_at)")
@Check(
  "(status IN ('succeeded','failed','cancelled')) = (finished_at IS NOT NULL)",
)
@Check("status <> 'queued' OR started_at IS NULL")
@Check("status IN ('queued','cancelled') OR started_at IS NOT NULL")
export class WorkflowRunEntity {
  @Column("boolean", { name: "step_pending", default: false })
  stepPending!: boolean;
  @Column("jsonb", { name: "debug_policy", nullable: true }) debugPolicy?: {
    field?: string;
    equals?: string;
    onFailure?: boolean;
    failed?: { nodeKey: string; message: string; code?: string };
  } | null;
  @Column("text", { array: true, default: "{}" }) breakpoints!: string[];
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "error_of", unique: true, nullable: true }) errorOf!:
    | string
    | null;
  @Column("uuid", { name: "version_id" }) versionId!: string;
  @Column("boolean", { name: "use_run_input", default: false })
  useRunInput!: boolean;
  @Column("uuid", { name: "rerun_of", nullable: true }) rerunOf!: string | null;
  @Column("uuid", { name: "retry_of", nullable: true }) retryOf!: string | null;
  @Column("text", { name: "retry_node", nullable: true }) retryNode!:
    | string
    | null;
  @Column("boolean", { default: true }) published!: boolean;
  @ManyToOne(() => WorkflowVersionEntity, { nullable: false })
  @JoinColumn([
    { name: "version_id", referencedColumnName: "id" },
    { name: "published", referencedColumnName: "published" },
  ])
  version!: Relation<WorkflowVersionEntity>;
  @Column("uuid", { name: "worker_token", nullable: true }) workerToken!:
    | string
    | null;
  @Column("timestamptz", { name: "lease_until", nullable: true })
  leaseUntil!: Date | null;
  @Column("timestamptz", { name: "resume_at", nullable: true })
  resumeAt!: Date | null;
  @Column("text", { name: "wait_node", nullable: true }) waitNode!:
    | string
    | null;
  @Column("integer", { name: "recovery_count", default: 0 })
  recoveryCount!: number;
  @Column("uuid", { name: "requested_by", nullable: true }) requestedBy!:
    | string
    | null;
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "requested_by" })
  requester!: Relation<UserEntity> | null;
  @Column("enum", {
    enum: [...runStatuses],
    enumName: "run_status",
    default: runMachine.initial,
  })
  status!: RunStatus;
  @Column("jsonb", { nullable: true }) input!: unknown;
  @Column("jsonb", { nullable: true }) output!: Record<string, Outputs> | null;
  @Column("text", { nullable: true, name: "error_message" }) errorMessage!:
    | string
    | null;
  @CreateDateColumn({ type: "timestamptz", name: "queued_at" }) queuedAt!: Date;
  @Column("timestamptz", { nullable: true, name: "started_at" })
  startedAt!: Date | null;
  @Column("timestamptz", { nullable: true, name: "finished_at" })
  finishedAt!: Date | null;
}
