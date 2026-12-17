import { ConflictException, NotFoundException } from "@nestjs/common";
import {
  findRunForUpdate,
  findWorkflow,
  latestVersion,
} from "@workflow/database";
import type { EntityManager } from "typeorm";

export { localPlayground, readGraph, writeGraph } from "@workflow/database";
export { metadata } from "./workflow.mapper";
export async function current(
  m: EntityManager,
  id: string,
  edit?: { revision: number },
) {
  const workflow = await findWorkflow(m, id, !!edit);
  if (!workflow) throw new NotFoundException("Workflow not found.");
  if (edit && workflow.revision !== edit.revision)
    throw new ConflictException(
      "This workflow changed. Reopen it before saving or publishing.",
    );
  const version = await latestVersion(m, id, !!edit);
  return { workflow, version };
}
export async function lockPlaygroundRun(
  m: EntityManager,
  workflowId: string,
  id: string,
) {
  const run = await findRunForUpdate(m, workflowId, id);
  if (!run) throw new NotFoundException("Run not found.");
  return run;
}
