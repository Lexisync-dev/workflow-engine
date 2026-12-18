import { NotFoundException } from "@nestjs/common";
import { findRunForUpdate } from "@workflow/database";
import type { EntityManager } from "typeorm";

export async function lockPlaygroundRun(
  manager: EntityManager,
  workflowId: string,
  runId: string,
) {
  const run = await findRunForUpdate(manager, workflowId, runId);
  if (!run) throw new NotFoundException("Run not found.");
  return run;
}
