import {
  Check,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from "typeorm";
import { WorkflowNodeEntity } from "./workflow-node.entity";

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
