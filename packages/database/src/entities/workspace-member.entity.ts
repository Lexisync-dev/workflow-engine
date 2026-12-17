import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from "typeorm";
import { UserEntity } from "./user.entity";
import { WorkspaceEntity } from "./workspace.entity";

@Entity("workspace_members")
@Check("role IN ('owner','editor','viewer')")
@Index("memberships_by_user", ["userId", "workspaceId"])
export class WorkspaceMemberEntity {
  @PrimaryColumn("uuid", { name: "workspace_id" }) workspaceId!: string;
  @PrimaryColumn("uuid", { name: "user_id" }) userId!: string;
  @Column("text") role!: "owner" | "editor" | "viewer";
  @ManyToOne(() => WorkspaceEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "workspace_id" })
  workspace!: Relation<WorkspaceEntity>;
  @ManyToOne(() => UserEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "user_id" })
  user!: Relation<UserEntity>;
}
