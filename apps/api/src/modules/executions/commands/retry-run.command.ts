import { ConflictException } from "@nestjs/common";
import { WorkflowRunEntity } from "@workflow/database";
import { type EntityManager, In } from "typeorm";
import { findRetryableNodeKey } from "../queries/retryable-node.query";
import { lockPlaygroundRun } from "../queries/run-lock.query";

export async function createRetryRun(
  manager: EntityManager,
  workflowId: string,
  runId: string,
) {
  const parent = await lockPlaygroundRun(manager, workflowId, runId);
  const retryNode = await findRetryableNodeKey(manager, parent);
  if (!retryNode)
    throw new ConflictException("This run has no failed node to retry.");
  const active = await manager.findOneBy(WorkflowRunEntity, {
    retryOf: runId,
    status: In(["queued", "running", "waiting"]),
  });
  if (active) return active;
  const versionId = parent.versionId;
  const run = await manager.save(
    manager.create(WorkflowRunEntity, {
      versionId,
      input: parent.input,
      useRunInput: parent.useRunInput,
      retryOf: runId,
      retryNode,
    }),
  );
  // Preserve the complete checkpoint in the same transaction as the queued run.
  await manager.query(
    `INSERT INTO reused_node_outputs(run_id,version_id,node_key,source_run_id,attempt)
 SELECT $1::uuid,version_id,node_key,source_run_id,attempt FROM reused_node_outputs WHERE run_id=$2
 UNION ALL
 SELECT $1::uuid,version_id,node_key,run_id,attempt FROM node_attempts WHERE run_id=$2 AND status='succeeded'`,
    [run.id, runId],
  );
  return run;
}
