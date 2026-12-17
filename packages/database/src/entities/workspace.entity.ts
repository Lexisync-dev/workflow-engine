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

export const LOCAL_WORKSPACE_ID = "00000000-0000-4000-8000-000000000001";

@Entity("users")
@Unique(["authIssuer", "authSubject"])
export class UserEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("text", { name: "auth_issuer" }) authIssuer!: string;
  @Column("text", { name: "auth_subject" }) authSubject!: string;
  @Column("text", { name: "display_name" }) displayName!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}

@Entity("workspaces")
@Check("btrim(name) <> ''")
export class WorkspaceEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("text") name!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}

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
