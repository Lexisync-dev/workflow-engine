import { ConflictException } from "@nestjs/common";
import type { Workflow } from "@workflow/contracts";
import type { EntityManager } from "typeorm";
import { LOCAL_WORKSPACE_ID } from "../database/workspace.entity";
import {
  WorkflowEdgeEntity,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "./workflow.entity";

export function readPrompts(version: WorkflowVersionEntity): string[] {
  const nodes = new Map(version.nodes.map((node) => [node.nodeKey, node]));
  const prompts: string[] = [];
  for (let i = 1; i <= nodes.size; i++) {
    const node = nodes.get(`step-${i}`);
    const edge = node?.outgoing[0];
    if (
      node?.kind !== "prompt" ||
      typeof node.config.prompt !== "string" ||
      Object.keys(node.config).length !== 1 ||
      node.outgoing.length !== (i < nodes.size ? 1 : 0) ||
      (edge &&
        (edge.targetKey !== `step-${i + 1}` ||
          edge.sourcePort !== "out" ||
          edge.targetPort !== "in"))
    ) {
      throw new ConflictException("This workflow requires a graph editor.");
    }
    prompts.push(node.config.prompt);
  }
  return prompts;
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
      nodes.slice(1).map((node, index) => ({
        versionId,
        sourceKey: nodes[index].nodeKey,
        targetKey: node.nodeKey,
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
