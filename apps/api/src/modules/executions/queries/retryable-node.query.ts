import {
  NodeAttemptEntity,
  WorkflowNodeEntity,
  type WorkflowRunEntity,
  WorkflowRunTransitionEntity,
} from "@workflow/database";
import { retryableKinds } from "@workflow/nodes";
import type { EntityManager } from "typeorm";

export async function findRetryableNodeKey(
  manager: EntityManager,
  run: WorkflowRunEntity,
) {
  if (run.status !== "failed") return null;
  const change = await manager.findOneBy(WorkflowRunTransitionEntity, {
    runId: run.id,
    toStatus: "failed",
  });
  const nodeKey = change?.metadata.nodeKey;
  if (typeof nodeKey !== "string") return null;
  const latest = await manager.findOne(NodeAttemptEntity, {
    where: { runId: run.id, nodeKey },
    order: { attempt: "DESC" },
  });
  if (latest?.status !== "failed") return null;
  const node = await manager.findOneBy(WorkflowNodeEntity, {
    versionId: run.versionId,
    nodeKey,
  });
  return node && retryableKinds.has(node.kind) ? nodeKey : null;
}
