import type { DataSource, EntityManager } from "typeorm";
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

// Keep waits eligible for redispatch until a worker actually claims them.
export async function dispatchDueWaits(
  db: DataSource,
  send: (id: string) => Promise<void>,
) {
  const due: { id: string }[] = await db.query(`SELECT id FROM workflow_runs
 WHERE status='waiting' AND resume_at<=statement_timestamp()
 ORDER BY resume_at,id LIMIT 100`);
  await Promise.all(due.map(({ id }) => send(id)));
}
