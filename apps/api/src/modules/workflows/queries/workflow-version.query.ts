import { ConflictException, NotFoundException } from "@nestjs/common";
import { findWorkflow, latestVersion } from "@workflow/database";
import type { EntityManager } from "typeorm";

export async function getCurrentWorkflowVersion(
  manager: EntityManager,
  workflowId: string,
  edit?: { revision: number },
) {
  const workflow = await findWorkflow(manager, workflowId, !!edit);
  if (!workflow) throw new NotFoundException("Workflow not found.");
  if (edit && workflow.revision !== edit.revision)
    throw new ConflictException(
      "This workflow changed. Reopen it before saving or publishing.",
    );
  const version = await latestVersion(manager, workflowId, !!edit);
  return { workflow, version };
}
