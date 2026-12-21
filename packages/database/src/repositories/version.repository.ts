import type { PlaygroundKind, WorkflowDefinition } from "@workflow/types";
import type { EntityManager } from "typeorm";
import { WorkflowEdgeEntity } from "../entities/workflow-edge.entity";
import { WorkflowNodeEntity } from "../entities/workflow-node.entity";
import { WorkflowVersionEntity } from "../entities/workflow-version.entity";
export function latestVersion(m: EntityManager, id: string, edit: boolean) {
  return m.findOneOrFail(WorkflowVersionEntity, {
    where: { workflowId: id },
    order: { versionNo: "DESC" },
    lock: edit ? { mode: "pessimistic_write" } : undefined,
  });
}
export async function readGraph(
  m: EntityManager,
  versionId: string,
): Promise<WorkflowDefinition> {
  const rows = await m.find(WorkflowNodeEntity, {
    where: { versionId },
    relations: { outgoing: true },
    order: {
      nodeKey: "ASC",
      outgoing: { targetKey: "ASC", sourcePort: "ASC", targetPort: "ASC" },
    },
  });
  return {
    nodes: rows.map(({ nodeKey, kind, label, x, y, config }) => ({
      id: nodeKey,
      kind: kind as PlaygroundKind,
      label,
      x,
      y,
      config: config as Record<string, string>,
    })),
    edges: rows.flatMap((n) =>
      n.outgoing.map((e) => ({
        source: n.nodeKey,
        target: e.targetKey,
        sourcePort: e.sourcePort,
        ...(e.targetPort === "in" ? {} : { targetPort: e.targetPort }),
      })),
    ),
  };
}

export async function writeGraph(
  m: EntityManager,
  versionId: string,
  graph: WorkflowDefinition,
) {
  if (graph.nodes.length)
    await m.insert(
      WorkflowNodeEntity,
      graph.nodes.map(({ id, kind, config, label, x, y }) => ({
        versionId,
        nodeKey: id,
        kind,
        config,
        label,
        x,
        y,
      })),
    );
  if (graph.edges.length)
    await m.insert(
      WorkflowEdgeEntity,
      graph.edges.map(({ source, target, sourcePort, targetPort }) => ({
        versionId,
        sourceKey: source,
        targetKey: target,
        sourcePort,
        targetPort: targetPort ?? "in",
      })),
    );
}
