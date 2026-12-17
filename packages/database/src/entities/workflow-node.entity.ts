import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from "typeorm";
import { WorkflowEdgeEntity } from "./workflow-edge.entity";
import { WorkflowVersionEntity } from "./workflow-version.entity";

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
