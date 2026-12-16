import { ConflictException } from "@nestjs/common";
import type { Workflow } from "@workflow/contracts";
import { chainEdges, orderChain } from "@workflow/graph";
import type { EntityManager } from "typeorm";
import { LOCAL_WORKSPACE_ID } from "../database/workspace.entity";
import {
  WorkflowEdgeEntity,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "./workflow.entity";

export function readPrompts(version: WorkflowVersionEntity): string[] {
  const nodes = version.nodes.map((node) => ({ id: node.nodeKey, node }));
  const edges = version.nodes.flatMap((node) =>
    node.outgoing.map((edge) => ({
      source: node.nodeKey,
      target: edge.targetKey,
      sourcePort: edge.sourcePort,
      targetPort: edge.targetPort,
    })),
  );
  const ordered = orderChain(nodes, edges);
  if (
    !ordered ||
    edges.some((e) => e.sourcePort !== "out" || e.targetPort !== "in")
  ) {
    throw new ConflictException("This workflow requires a graph editor.");
  }
  return ordered.map(({ id, node }, index) => {
    if (
      id !== `step-${index + 1}` ||
      node.kind !== "prompt" ||
      typeof node.config.prompt !== "string" ||
      Object.keys(node.config).length !== 1
    ) {
      throw new ConflictException("This workflow requires a graph editor.");
    }
    return node.config.prompt;
  });
}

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
