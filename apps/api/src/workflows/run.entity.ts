import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from "typeorm";
import { UserEntity } from "../database/workspace.entity";
import { WorkflowNodeEntity, WorkflowVersionEntity } from "./workflow.entity";

const statuses = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;
type Status = (typeof statuses)[number];

@Entity("workflow_runs")
@Unique(["id", "versionId"])
@Index("version_history", ["versionId", "queuedAt"])
@Index("pending_runs", ["queuedAt", "id"], { where: "status = 'queued'" })
@Check("published")
@Check("started_at >= queued_at")
@Check("finished_at >= coalesce(started_at, queued_at)")
@Check(
  "(status IN ('succeeded','failed','cancelled')) = (finished_at IS NOT NULL)",
)
@Check("status <> 'queued' OR started_at IS NULL")
@Check("status IN ('queued','cancelled') OR started_at IS NOT NULL")
export class WorkflowRunEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "version_id" }) versionId!: string;
  @Column("boolean", { default: true }) published!: boolean;
  @ManyToOne(() => WorkflowVersionEntity, { nullable: false })
  @JoinColumn([
    { name: "version_id", referencedColumnName: "id" },
    { name: "published", referencedColumnName: "published" },
  ])
  version!: Relation<WorkflowVersionEntity>;
  @Column("uuid", { name: "requested_by", nullable: true }) requestedBy!:
    | string
    | null;
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "requested_by" })
  requester!: Relation<UserEntity> | null;
  @Column("enum", {
    enum: [...statuses],
    enumName: "run_status",
    default: "queued",
  })
  status!: Status;
  @Column("jsonb", { nullable: true }) input!: unknown;
  @Column("jsonb", { nullable: true }) output!: unknown;
  @Column("text", { nullable: true, name: "error_message" }) errorMessage!:
    | string
    | null;
  @CreateDateColumn({ type: "timestamptz", name: "queued_at" }) queuedAt!: Date;
  @Column("timestamptz", { nullable: true, name: "started_at" })
  startedAt!: Date | null;
  @Column("timestamptz", { nullable: true, name: "finished_at" })
  finishedAt!: Date | null;
}

@Entity("node_attempts")
@Index("attempts_by_node", ["versionId", "nodeKey"])
@Check("attempt > 0")
@Check("status <> 'queued'")
@Check("input_tokens >= 0")
@Check("output_tokens >= 0")
@Check("finished_at >= started_at")
@Check("(status = 'running') = (finished_at IS NULL)")
export class NodeAttemptEntity {
  @PrimaryColumn("uuid", { name: "run_id" }) runId!: string;
  @Column("uuid", { name: "version_id" }) versionId!: string;
  @PrimaryColumn("text", { name: "node_key" }) nodeKey!: string;
  @PrimaryColumn("integer") attempt!: number;
  @ManyToOne(() => WorkflowRunEntity, { nullable: false, onDelete: "CASCADE" })
  @JoinColumn([
    { name: "run_id", referencedColumnName: "id" },
    { name: "version_id", referencedColumnName: "versionId" },
  ])
  run!: Relation<WorkflowRunEntity>;
  @ManyToOne(() => WorkflowNodeEntity, { nullable: false })
  @JoinColumn([
    { name: "version_id", referencedColumnName: "versionId" },
    { name: "node_key", referencedColumnName: "nodeKey" },
  ])
  node!: Relation<WorkflowNodeEntity>;
  @Column("enum", {
    enum: [...statuses],
    enumName: "run_status",
    default: "running",
  })
  status!: Exclude<Status, "queued">;
  @Column("text", { nullable: true }) model!: string | null;
  @Column("integer", { name: "input_tokens", nullable: true }) inputTokens!:
    | number
    | null;
  @Column("integer", { name: "output_tokens", nullable: true }) outputTokens!:
    | number
    | null;
  @Column("jsonb", { nullable: true }) output!: unknown;
  @Column("text", { nullable: true, name: "error_message" }) errorMessage!:
    | string
    | null;
  @CreateDateColumn({ type: "timestamptz", name: "started_at" })
  startedAt!: Date;
  @Column("timestamptz", { nullable: true, name: "finished_at" })
  finishedAt!: Date | null;
}
