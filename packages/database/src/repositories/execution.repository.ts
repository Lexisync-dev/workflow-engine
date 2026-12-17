import type { EntityManager } from "typeorm";
import { WorkflowRunEntity } from "../entities/workflow-run.entity";
import { localPlayground } from "./workflow.repository";
export async function findRunForUpdate(
  m: EntityManager,
  workflowId: string,
  id: string,
) {
  return m.findOne(WorkflowRunEntity, {
    where: {
      id,
      version: { workflow: { ...localPlayground, id: workflowId } },
    },
    lock: { mode: "pessimistic_write", tables: ["workflow_runs"] },
  });
}
