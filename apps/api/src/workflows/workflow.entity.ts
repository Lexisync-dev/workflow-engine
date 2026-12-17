import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from "typeorm";
import { UserEntity, WorkspaceEntity } from "../database/workspace.entity";

@Entity("workflows")
@Index("active_workflows", ["workspaceId", "updatedAt", "id"], {
  where: "archived_at IS NULL",
})
export class WorkflowEntity {
  @PrimaryColumn("text") id!: string;
  @Column("uuid", { name: "workspace_id" }) workspaceId!: string;
  @ManyToOne(() => WorkspaceEntity, { nullable: false })
  @JoinColumn({ name: "workspace_id" })
  workspace!: Relation<WorkspaceEntity>;
  @Column("text") name!: string;
  @Column("boolean", { name: "is_playground", default: false })
  isPlayground!: boolean;
  @Column("integer", { default: 1 }) revision!: number;
  @Column("text") description!: string;
  @Column("timestamptz") createdAt!: Date;
  @Column("timestamptz") updatedAt!: Date;
  @Column("timestamptz", { name: "archived_at", nullable: true })
  archivedAt!: Date | null;
  @OneToMany(
    () => WorkflowVersionEntity,
    (v) => v.workflow,
  )
  versions!: Relation<WorkflowVersionEntity[]>;
}

@Entity("workflow_versions")
@Unique(["workflowId", "versionNo"])
@Unique(["id", "published"])
@Index("one_draft", ["workflowId"], {
  unique: true,
  where: "published_at IS NULL",
})
@Check("version_no > 0")
@Check("published_at >= created_at")
export class WorkflowVersionEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("text", { name: "workflow_id" }) workflowId!: string;
  @ManyToOne(
    () => WorkflowEntity,
    (w) => w.versions,
    { nullable: false, onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "workflow_id" })
  workflow!: Relation<WorkflowEntity>;
  @Column("integer", { name: "version_no" }) versionNo!: number;
  @Column("uuid", { name: "created_by", nullable: true }) createdBy!:
    | string
    | null;
  @ManyToOne(() => UserEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "created_by" })
  author!: Relation<UserEntity> | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @Column("timestamptz", { name: "published_at", nullable: true })
  publishedAt!: Date | null;
  @Column({
    type: "boolean",
    asExpression: "published_at IS NOT NULL",
    generatedType: "STORED",
    insert: false,
    update: false,
  })
  readonly published!: boolean;
  @OneToMany(
    () => WorkflowNodeEntity,
    (n) => n.version,
  )
  nodes!: Relation<WorkflowNodeEntity[]>;
}

@Entity("workflow_nodes")
@Check("btrim(node_key) <> ''")
@Check("btrim(kind) <> ''")
@Check("jsonb_typeof(config) = 'object'")
export class WorkflowNodeEntity {
  @PrimaryColumn("uuid", { name: "version_id" }) versionId!: string;
  @ManyToOne(
    () => WorkflowVersionEntity,
    (v) => v.nodes,
    { nullable: false, onDelete: "CASCADE" },
  )
  @JoinColumn({ name: "version_id" })
  version!: Relation<WorkflowVersionEntity>;
  @PrimaryColumn("text", { name: "node_key" }) nodeKey!: string;
  @OneToMany(
    () => WorkflowEdgeEntity,
    (e) => e.source,
  )
  outgoing!: Relation<WorkflowEdgeEntity[]>;
  @Column("text") kind!: string;
  @Column("text", { default: "" }) label!: string;
  @Column("jsonb", { default: {} }) config!: Record<string, unknown>;
  @Column("real", { default: 0 }) x!: number;
  @Column("real", { default: 0 }) y!: number;
}

@Entity("workflow_edges")
@Check("source_key <> target_key")
@Index("incoming_edges", ["versionId", "targetKey"])
export class WorkflowEdgeEntity {
  @PrimaryColumn("uuid", { name: "version_id" }) versionId!: string;
  @PrimaryColumn("text", { name: "source_key" }) sourceKey!: string;
  @PrimaryColumn("text", { name: "source_port", default: "out" })
  sourcePort!: string;
  @PrimaryColumn("text", { name: "target_key" }) targetKey!: string;
  @PrimaryColumn("text", { name: "target_port", default: "in" })
  targetPort!: string;
  @ManyToOne(() => WorkflowNodeEntity, { nullable: false, onDelete: "CASCADE" })
  @JoinColumn([
    { name: "version_id", referencedColumnName: "versionId" },
    { name: "source_key", referencedColumnName: "nodeKey" },
  ])
  source!: Relation<WorkflowNodeEntity>;
  @ManyToOne(() => WorkflowNodeEntity, { nullable: false, onDelete: "CASCADE" })
  @JoinColumn([
    { name: "version_id", referencedColumnName: "versionId" },
    { name: "target_key", referencedColumnName: "nodeKey" },
  ])
  target!: Relation<WorkflowNodeEntity>;
}
