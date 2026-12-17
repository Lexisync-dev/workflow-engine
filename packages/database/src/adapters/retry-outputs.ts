import type { EntityManager } from "typeorm";
import { NodeAttemptEntity } from "../entities/node-attempt.entity";
import type { WorkflowRunEntity } from "../entities/workflow-run.entity";

// References point straight to the successful attempt, even after repeated retries.
export async function reusedAttempts(m: EntityManager, run: WorkflowRunEntity) {
  if (!run.retryOf) return [];
  return m
    .createQueryBuilder(NodeAttemptEntity, "a")
    .innerJoin(
      "reused_node_outputs",
      "saved",
      "saved.source_run_id=a.run_id AND saved.node_key=a.node_key AND saved.attempt=a.attempt",
    )
    .where("saved.run_id=:id", { id: run.id })
    .getMany();
}
