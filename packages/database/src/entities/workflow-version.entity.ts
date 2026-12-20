import type { CanvasAnnotation } from "@workflow/types";
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
  Unique,
} from "typeorm";
import { UserEntity } from "./user.entity";
import { WorkflowEntity } from "./workflow.entity";
import { WorkflowNodeEntity } from "./workflow-node.entity";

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
  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  annotations!: CanvasAnnotation[];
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
