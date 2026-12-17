// Historical records exercise graph migrations and the generic engine, never production handlers.
interface Workflow {
  id: string;
  name: string;
  description: string;
  steps: string[];
  createdAt: string;
  updatedAt: string;
}

import {
  LOCAL_WORKSPACE_ID,
  WorkflowEdgeEntity,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "@workflow/database";
import { chainEdges } from "@workflow/graph";
import type { EntityManager } from "typeorm";

export async function insertPrompts(
  manager: EntityManager,
  versionId: string,
  steps: string[],
) {
  if (!steps.length) return;
  const nodes = steps.map((prompt, index) => ({
    versionId,
    nodeKey: `step-${index + 1}`,
    kind: "prompt",
    config: { prompt },
    x: index * 300,
    y: 0,
  }));
  await manager.insert(WorkflowNodeEntity, nodes);
  if (nodes.length > 1)
    await manager.insert(
      WorkflowEdgeEntity,
      chainEdges(nodes.map((n) => n.nodeKey)).map(({ source, target }) => ({
        versionId,
        sourceKey: source,
        targetKey: target,
        sourcePort: "out",
        targetPort: "in",
      })),
    );
}

// Caller supplies a transaction so metadata and graph are committed together.
export async function insertWorkflow(
  manager: EntityManager,
  workflow: Workflow,
) {
  const { steps, createdAt, updatedAt, ...metadata } = workflow;
  const result = await manager
    .createQueryBuilder()
    .insert()
    .into(WorkflowEntity)
    .values({
      ...metadata,
      workspaceId: LOCAL_WORKSPACE_ID,
      createdAt: new Date(createdAt),
      updatedAt: new Date(updatedAt),
    })
    .orIgnore()
    .returning("id")
    .execute();
  if (!result.raw.length) return false;
  const versionId = crypto.randomUUID();
  await manager.insert(WorkflowVersionEntity, {
    id: versionId,
    workflowId: workflow.id,
    versionNo: 1,
    createdAt: new Date(updatedAt),
  });
  await insertPrompts(manager, versionId, steps);
  return true;
}
