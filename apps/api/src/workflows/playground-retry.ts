import { ConflictException } from "@nestjs/common";
import { type EntityManager, In } from "typeorm";
import { handlers } from "./playground";
import { lockPlaygroundRun } from "./playground-store";
import { NodeAttemptEntity, WorkflowRunEntity } from "./run.entity";
import { WorkflowRunTransitionEntity } from "./run-transition.entity";
import { WorkflowNodeEntity } from "./workflow.entity";

export async function failedNode(m: EntityManager, run: WorkflowRunEntity) {
  if (run.status !== "failed") return null;
  const change = await m.findOneBy(WorkflowRunTransitionEntity, {
    runId: run.id,
    toStatus: "failed",
  });
  const nodeKey = change?.metadata.nodeKey;
  if (typeof nodeKey !== "string") return null;
  const latest = await m.findOne(NodeAttemptEntity, {
    where: { runId: run.id, nodeKey },
    order: { attempt: "DESC" },
  });
  if (latest?.status !== "failed") return null;
  const node = await m.findOneBy(WorkflowNodeEntity, {
    versionId: run.versionId,
    nodeKey,
  });
  return node && Object.hasOwn(handlers, node.kind) ? nodeKey : null;
}

export async function createRetry(
  m: EntityManager,
  workflowId: string,
  id: string,
) {
  const parent = await lockPlaygroundRun(m, workflowId, id);
  const retryNode = await failedNode(m, parent);
  if (!retryNode)
    throw new ConflictException("This run has no failed node to retry.");
  const active = await m.findOneBy(WorkflowRunEntity, {
    retryOf: id,
    status: In(["queued", "running"]),
  });
  if (active) return active;
  const versionId = parent.versionId;
  const run = await m.save(
    m.create(WorkflowRunEntity, {
      versionId,
      input: parent.input,
      useRunInput: parent.useRunInput,
      retryOf: id,
      retryNode,
    }),
  );
  // Preserve the complete checkpoint in the same transaction as the queued run.
  await m.query(
    `INSERT INTO reused_node_outputs(run_id,version_id,node_key,source_run_id,attempt)
 SELECT $1::uuid,version_id,node_key,source_run_id,attempt FROM reused_node_outputs WHERE run_id=$2
 UNION ALL
 SELECT $1::uuid,version_id,node_key,run_id,attempt FROM node_attempts WHERE run_id=$2 AND status='succeeded'`,
    [run.id, id],
  );
  return run;
}
