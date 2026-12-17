import { type EntityManager, IsNull } from "typeorm";
import { WorkflowEntity } from "../entities/workflow.entity";
import { LOCAL_WORKSPACE_ID } from "../entities/workspace.entity";
export const localPlayground = {
  workspaceId: LOCAL_WORKSPACE_ID,
  archivedAt: IsNull(),
  isPlayground: true,
};

export function findWorkflow(m: EntityManager, id: string, edit: boolean) {
  return m.findOne(WorkflowEntity, {
    where: { ...localPlayground, id },
    lock: edit ? { mode: "pessimistic_write" } : undefined,
  });
}
