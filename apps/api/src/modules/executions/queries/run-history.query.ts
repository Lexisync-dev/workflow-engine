import { NotFoundException } from "@nestjs/common";
import type {
  ExecutionFilters,
  NodeHistory,
  RunDetail,
  RunPage,
  RunSummary,
  WorkspaceRunPage,
} from "@workflow/contracts";
import {
  LoopBatchEntity,
  localPlayground,
  NodeAttemptEntity,
  readGraph,
  reusedAttempts,
  WorkflowEntity,
  WorkflowRunEntity,
} from "@workflow/database";
import { DirectedGraph } from "@workflow/graph";
import {
  isTrigger,
  joinPlan,
  object,
  outputPorts,
} from "@workflow/node-definitions";
import type { EntityManager } from "typeorm";

import { resolveTriggerInput } from "../../workflows/workflow.validation";
import { findRetryableNodeKey } from "./retryable-node.query";

function mapRunSummary(run: WorkflowRunEntity): RunSummary {
  return {
    id: run.id,
    ...(run.errorOf ? { errorOf: run.errorOf } : {}),
    rerunOf: run.rerunOf,
    retryOf: run.retryOf,
    retryNode: run.retryNode,
    versionNo: run.version.versionNo,
    status: run.status,
    ...(run.resumeAt && run.waitNode
      ? {
          wait: {
            ...(run.breakpoints?.includes(run.waitNode)
              ? {
                  breakpoint: true,
                  ...(run.debugPolicy?.failed ? { failure: true } : {}),
                }
              : {}),
            nodeKey: run.waitNode,
            resumeAt: run.resumeAt.toISOString(),
          },
        }
      : {}),
    queuedAt: run.queuedAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}

function runRows(manager: EntityManager) {
  return manager
    .createQueryBuilder(WorkflowRunEntity, "r")
    .innerJoin("r.version", "v")
    .select([
      "r.id",
      "r.errorOf",
      "r.rerunOf",
      "r.retryOf",
      "r.retryNode",
      "r.status",
      "r.resumeAt",
      "r.waitNode",
      "r.breakpoints",
      "r.debugPolicy",
      "r.queuedAt",
      "r.startedAt",
      "r.finishedAt",
      "v.id",
      "v.versionNo",
    ]);
}

export async function listWorkspaceRuns(
  manager: EntityManager,
  filters: ExecutionFilters,
): Promise<WorkspaceRunPage> {
  const { workflowId, status, from, until, before } = filters;
  const query = runRows(manager)
    .innerJoin("v.workflow", "w")
    .addSelect(["w.id", "w.name"])
    .where(
      "w.workspace_id=:workspace AND w.is_playground AND w.archived_at IS NULL",
      { workspace: localPlayground.workspaceId },
    );
  if (workflowId) query.andWhere("w.id=:workflowId", { workflowId });
  if (status) query.andWhere("r.status=:status", { status });
  if (from) query.andWhere("r.queued_at>=:from", { from });
  if (until) query.andWhere("r.queued_at<:until", { until });
  if (before)
    query.andWhere(
      `(r.queued_at,r.id)<(SELECT older.queued_at,older.id FROM workflow_runs older
 JOIN workflow_versions ov ON ov.id=older.version_id JOIN workflows ow ON ow.id=ov.workflow_id
 WHERE older.id=:before AND ow.workspace_id=:workspace AND ow.is_playground AND ow.archived_at IS NULL)`,
      { before },
    );
  const page = await query
    .orderBy("r.queued_at", "DESC")
    .addOrderBy("r.id", "DESC")
    .limit(31)
    .getMany();
  return {
    runs: page.slice(0, 30).map((run) => ({
      ...mapRunSummary(run),
      workflowId: run.version.workflow.id,
      workflowName: run.version.workflow.name,
      versionId: run.version.id,
    })),
    next: page.length > 30 ? page[29].id : null,
  };
}

export async function listRunHistory(
  manager: EntityManager,
  workflowId: string,
  before?: string,
): Promise<RunPage> {
  if (
    !(await manager.existsBy(WorkflowEntity, {
      id: workflowId,
      ...localPlayground,
    }))
  )
    throw new NotFoundException("Workflow not found.");
  const query = runRows(manager)
    .where("v.workflow_id = :workflowId", { workflowId })
    .orderBy("r.queued_at", "DESC")
    .addOrderBy("r.id", "DESC")
    .limit(21);
  // Compare the original timestamps in PostgreSQL to retain microsecond precision.
  if (before)
    query.andWhere(
      `(r.queued_at,r.id) < (
 SELECT older.queued_at,older.id FROM workflow_runs older
 JOIN workflow_versions ov ON ov.id=older.version_id
 WHERE older.id=:before AND ov.workflow_id=:workflowId)`,
      { before },
    );
  const page = await query.getMany();
  return {
    runs: page.slice(0, 20).map(mapRunSummary),
    next: page.length > 20 ? page[19].id : null,
  };
}

export async function inspectRun(
  manager: EntityManager,
  workflowId: string,
  runId: string,
): Promise<RunDetail> {
  const run = await manager.findOne(WorkflowRunEntity, {
    where: {
      id: runId,
      version: { workflow: { ...localPlayground, id: workflowId } },
    },
    relations: { version: true },
  });
  if (!run) throw new NotFoundException("Run not found.");
  const graph = await readGraph(manager, run.versionId);
  const input = resolveTriggerInput(
    run,
    graph.nodes.find((n) => isTrigger(n.kind))?.config.json,
  );
  const attempts = await manager.find(NodeAttemptEntity, {
    where: { runId },
    order: { attempt: "ASC" },
  });
  attempts.push(...(await reusedAttempts(manager, run)));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const order = new DirectedGraph(
    [...byId.keys()],
    graph.edges,
  ).topologicalSort();
  const incoming = new Map<string, NodeHistory["inputs"]>();
  // Published graphs are immutable. Follow the same active ports and source
  // order as ExecutionPlan, including runs saved before the inspector existed.
  const progress = new Map<string, { completed: number; processed: number }>();
  if (graph.nodes.some((node) => node.kind === "loopOverItems")) {
    const batches = await manager
      .getRepository(LoopBatchEntity)
      .createQueryBuilder("b")
      .select("b.node_key", "key")
      .addSelect("COUNT(*)::int", "completed")
      .addSelect("SUM(jsonb_array_length(b.items))::int", "processed")
      .where("b.run_id = :runId", { runId })
      .groupBy("b.node_key")
      .getRawMany<{ key: string; completed: number; processed: number }>();
    for (const row of batches) progress.set(row.key, row);
  }
  const nodes = order.map((nodeId) => {
    const node = byId.get(nodeId);
    if (!node) throw new Error("Missing published node.");
    const history = attempts.filter((a) => a.nodeKey === nodeId);
    const inputs: NodeHistory["inputs"] =
      history.length || (run.status === "waiting" && run.waitNode === nodeId)
        ? (incoming.get(nodeId) ?? [])
        : [];
    if (history.length && isTrigger(node.kind)) {
      inputs.push({
        source: null,
        sourcePort: "trigger",
        value: input,
      });
    }
    const output = history.find((a) => a.status === "succeeded")?.output;
    if (output)
      for (const edge of graph.edges) {
        if (edge.source !== nodeId || !Object.hasOwn(output, edge.sourcePort))
          continue;
        const values = incoming.get(edge.target) ?? [];
        values.push({
          source: nodeId,
          sourcePort: edge.sourcePort,
          ...(edge.targetPort ? { targetPort: edge.targetPort } : {}),
          value: output[edge.sourcePort],
        });
        incoming.set(edge.target, values);
      }
    const loopInput = inputs[0]?.value;
    const loopSize =
      node.kind === "loopOverItems" &&
      object(loopInput) &&
      Array.isArray(loopInput.items) &&
      loopInput.count === loopInput.items.length
        ? loopInput.count
        : undefined;
    const batches = progress.get(nodeId);
    const total = loopSize
      ? Math.ceil(loopSize / Number(node.config.batchSize))
      : 0;
    const counts =
      object(output?.out) &&
      typeof output.out.count === "number" &&
      object(inputs[0]?.value) &&
      typeof inputs[0].value.count === "number"
        ? { input: inputs[0].value.count, output: output.out.count }
        : undefined;
    return {
      id: nodeId,
      reusedFrom: history.find((a) => a.runId !== runId)?.runId ?? null,
      label: node.label,
      kind: node.kind,
      ...(node.kind === "join" &&
      output &&
      !history.some((a) => a.status === "succeeded" && a.errorMessage)
        ? {
            joinCounts: joinPlan(
              node.config,
              inputs.map((i) => ({
                port: i.targetPort ?? "in",
                value: i.value,
              })),
            ).counts,
          }
        : {}),
      ...(loopSize !== undefined
        ? {
            loopProgress: {
              items: loopSize,
              total,
              processed: output ? loopSize : (batches?.processed ?? 0),
              completed: output ? total : (batches?.completed ?? 0),
            },
          }
        : {}),
      ...(counts && node.kind === "append"
        ? { appendCounts: { collections: inputs.length, items: counts.output } }
        : {}),
      ...(counts &&
      (["aggregate", "groupBy", "flatten"].includes(node.kind) ||
        (["text", "dateTime"].includes(node.kind) &&
          node.config.scope === "collection"))
        ? { summaryCounts: counts }
        : {}),
      ...(counts && ["filter", "limit", "removeDuplicates"].includes(node.kind)
        ? {
            itemCounts: {
              matched: counts.output,
              excluded: counts.input - counts.output,
            },
          }
        : {}),
      ...(node.kind === "switch" && output
        ? {
            matchedPorts: outputPorts(node.kind, node.config)
              .filter((p) => Object.hasOwn(output, p.id))
              .map(({ id, label }) => ({ id, label })),
          }
        : {}),
      inputs,
      attempts: history.map((a) => ({
        attempt: a.attempt,
        status: a.status,
        startedAt: a.startedAt.toISOString(),
        finishedAt: a.finishedAt?.toISOString() ?? null,
        errorMessage: a.errorMessage,
        output: a.output,
      })),
    };
  });
  return {
    ...mapRunSummary(run),
    input,
    failedNode: await findRetryableNodeKey(manager, run),
    errorMessage: run.errorMessage,
    nodes,
  };
}
