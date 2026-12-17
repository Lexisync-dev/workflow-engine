import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from "typeorm";

export const LOCAL_WORKSPACE_ID = "00000000-0000-4000-8000-000000000001";

@Entity("workspaces")
@Check("btrim(name) <> ''")
export class WorkspaceEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("text") name!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
