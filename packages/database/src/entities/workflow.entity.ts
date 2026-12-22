import type { WorkflowOrganization } from "@workflow/types";
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from "typeorm";
import { WorkflowVersionEntity } from "./workflow-version.entity";
import { WorkspaceEntity } from "./workspace.entity";

@Entity("workflows")
@Index("active_workflows", ["workspaceId", "updatedAt", "id"], {
  where: "archived_at IS NULL",
})
export class WorkflowEntity {
  @Column("jsonb", { nullable: true })
  organization!: WorkflowOrganization | null;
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
