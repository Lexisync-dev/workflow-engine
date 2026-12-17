import { ConflictException, NotFoundException } from "@nestjs/common";
import type {
  PlaygroundDraft,
  PlaygroundKind,
  PlaygroundResult,
  PlaygroundVersion,
} from "@workflow/contracts";
import { type EntityManager, IsNull } from "typeorm";
import { LOCAL_WORKSPACE_ID } from "../database/workspace.entity";
import { reusedAttempts } from "./retry-outputs";
import { NodeAttemptEntity, WorkflowRunEntity } from "./run.entity";
import { RunTransitionsService } from "./run-transitions.service";
import {
  WorkflowEdgeEntity,
  WorkflowEntity,
  WorkflowNodeEntity,
  WorkflowVersionEntity,
} from "./workflow.entity";

export const localPlayground = {
  workspaceId: LOCAL_WORKSPACE_ID,
  archivedAt: IsNull(),
  isPlayground: true,
};

export async function current(
  m: EntityManager,
  id: string,
  edit?: { revision: number },
) {
  const workflow = await m.findOne(WorkflowEntity, {
    where: { ...localPlayground, id },
    lock: edit ? { mode: "pessimistic_write" } : undefined,
  });
  if (!workflow) throw new NotFoundException("Workflow not found.");
  if (edit && workflow.revision !== edit.revision)
    throw new ConflictException(
      "This workflow changed. Reopen it before saving or publishing.",
    );
  const version = await m.findOneOrFail(WorkflowVersionEntity, {
    where: { workflowId: id },
    order: { versionNo: "DESC" },
    lock: edit ? { mode: "pessimistic_write" } : undefined,
  });
  return { workflow, version };
}

export function metadata(
  { id, name, revision }: WorkflowEntity,
  version: WorkflowVersionEntity,
): PlaygroundVersion {
  return {
    id,
    name,
    revision,
    versionId: version.id,
    versionNo: version.versionNo,
    published: !!version.publishedAt,
  };
}

export async function readGraph(
  m: EntityManager,
  versionId: string,
): Promise<Omit<PlaygroundDraft, "name">> {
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
      })),
    ),
  };
}

export async function writeGraph(
  m: EntityManager,
  versionId: string,
  graph: PlaygroundDraft,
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
      graph.edges.map(({ source, target, sourcePort }) => ({
        versionId,
        sourceKey: source,
        targetKey: target,
        sourcePort,
        targetPort: "in",
      })),
    );
}

export async function resultFor(
  m: EntityManager,
  run: WorkflowRunEntity,
): Promise<PlaygroundResult> {
  const history = await new RunTransitionsService(
    m.getRepository(WorkflowRunEntity),
  ).history(run.id);
  const attempts = await m.find(NodeAttemptEntity, {
    where: { runId: run.id },
    order: { attempt: "ASC", startedAt: "ASC" },
  });
  attempts.push(...(await reusedAttempts(m, run)));
  const latest = new Map(attempts.map((a) => [a.nodeKey, a]));
  return {
    status: run.status,
    errorMessage: run.errorMessage,
    output: run.output,
    durationMs:
      (run.finishedAt ?? new Date()).getTime() - run.queuedAt.getTime(),
    events: history.map((t) => t.toStatus),
    attempts: Array.from(latest.values(), ({ nodeKey, status, output }) => ({
      nodeKey,
      status,
      output,
    })),
  };
}

export async function lockPlaygroundRun(
  m: EntityManager,
  workflowId: string,
  id: string,
) {
  const run = await m.findOne(WorkflowRunEntity, {
    where: {
      id,
      version: { workflow: { ...localPlayground, id: workflowId } },
    },
    lock: { mode: "pessimistic_write", tables: ["workflow_runs"] },
  });
  if (!run) throw new NotFoundException("Run not found.");
  return run;
}
