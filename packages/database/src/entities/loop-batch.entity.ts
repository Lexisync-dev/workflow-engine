import type { Json } from "@workflow/types";
import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity("loop_batches")
export class LoopBatchEntity {
  @PrimaryColumn("uuid", { name: "run_id" }) runId!: string;
  @PrimaryColumn("text", { name: "node_key" }) nodeKey!: string;
  @PrimaryColumn("integer") batch!: number;
  @Column("integer") attempt!: number;
  @Column("jsonb") items!: { index: number; json: Json }[];
  @CreateDateColumn({ name: "completed_at", type: "timestamptz" })
  completedAt!: Date;
}
