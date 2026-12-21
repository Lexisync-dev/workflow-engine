import type { Outputs } from "@workflow/engine";
import { type AttemptStatus, attemptMachine, runStatuses } from "@workflow/fsm";
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from "typeorm";
import { WorkflowNodeEntity } from "./workflow-node.entity";
import { WorkflowRunEntity } from "./workflow-run.entity";

@Entity("node_attempts")
@Index("attempts_by_node", ["versionId", "nodeKey"])
@Check("attempt > 0")
@Check("status::text NOT IN ('queued','waiting')")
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
    enum: [...runStatuses],
    enumName: "run_status",
    default: attemptMachine.initial,
  })
  status!: AttemptStatus;
  @Column("text", { nullable: true }) model!: string | null;
  @Column("integer", { name: "input_tokens", nullable: true }) inputTokens!:
    | number
    | null;
  @Column("integer", { name: "output_tokens", nullable: true }) outputTokens!:
    | number
    | null;
  @Column("jsonb", { nullable: true }) output!: Outputs | null;
  @Column("text", { nullable: true, name: "error_message" }) errorMessage!:
    | string
    | null;
  @CreateDateColumn({ type: "timestamptz", name: "started_at" })
  startedAt!: Date;
  @Column("timestamptz", { nullable: true, name: "finished_at" })
  finishedAt!: Date | null;
}
