import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";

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
