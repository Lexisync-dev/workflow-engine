import { Check, Column, Entity, PrimaryColumn } from "typeorm";
@Entity("workflow_error_handlers")
@Check("workflow_id<>source_workflow_id")
export class WorkflowErrorHandlerEntity {
  @PrimaryColumn("text", { name: "workflow_id" }) workflowId!: string;
  @Column("text", { name: "source_workflow_id", unique: true })
  sourceWorkflowId!: string;
  @Column("uuid", { name: "active_version_id" }) activeVersionId!: string;
  @Column("boolean", { default: true }) published!: boolean;
}
