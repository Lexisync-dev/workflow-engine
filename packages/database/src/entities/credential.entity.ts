import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
  UpdateDateColumn,
} from "typeorm";
import { WorkspaceEntity } from "./workspace.entity";

@Entity("credentials")
@Index("workspace_credentials", ["workspaceId", "createdAt"])
export class CredentialEntity {
  @PrimaryColumn("uuid") id!: string;
  @Column("uuid", { name: "workspace_id" }) workspaceId!: string;
  @ManyToOne(() => WorkspaceEntity, { nullable: false })
  @JoinColumn({ name: "workspace_id" })
  workspace!: Relation<WorkspaceEntity>;
  @Column("text") name!: string;
  @Column("text") kind!: "apiKey" | "bearer" | "webhook";
  @Column("integer", { default: 1 }) revision!: number;
  @Column("text", { name: "key_id", select: false, nullable: true }) keyId!:
    | string
    | null;
  @Column("bytea", { select: false, nullable: true })
  ciphertext!: Buffer | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
  @Column("timestamptz", { name: "revoked_at", nullable: true })
  revokedAt!: Date | null;
}
