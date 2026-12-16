import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { attemptMachine } from "@workflow/fsm";
import { DirectedGraph, GraphError } from "@workflow/graph";
import type { Repository } from "typeorm";
import { NodeAttemptEntity, WorkflowRunEntity } from "./run.entity";
import { lockRun, recordTransition } from "./run-transitions.service";
import { WorkflowNodeEntity } from "./workflow.entity";

export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };
type Outputs = Record<string, Json>;
export interface NodeContext {
  runId: string;
  nodeKey: string;
  config: Record<string, unknown>;
  input: Json;
  inputs: { port: string; source: string; value: Json }[];
}
export type NodeExecutor = (context: NodeContext) => Outputs | Promise<Outputs>;
export type Executors = Readonly<Record<string, NodeExecutor>>;

class InvalidPlan extends Error {}

function plan(nodes: WorkflowNodeEntity[], executors: Executors) {
  if (!nodes.length) throw new InvalidPlan("Workflow has no nodes.");
  const byId = new Map(nodes.map((node) => [node.nodeKey, node]));
  const graph = new DirectedGraph(
    [...byId.keys()],
    nodes.flatMap((node) =>
      node.outgoing.map((edge) => ({
        source: node.nodeKey,
        target: edge.targetKey,
        sourcePort: edge.sourcePort,
        targetPort: edge.targetPort,
      })),
    ),
  );
  const order = graph.topologicalSort().map((key) => {
    const node = byId.get(key) as WorkflowNodeEntity;
    if (
      !Object.hasOwn(executors, node.kind) ||
      typeof executors[node.kind] !== "function"
    )
      throw new InvalidPlan(`Unsupported node kind: ${node.kind}`);
    return { node, execute: executors[node.kind] };
  });
  return { graph, order };
}

// Enforce JSONB-compatible values and isolate downstream handlers from mutation.
function snapshot(result: Outputs): Outputs {
  if (!result || Array.isArray(result) || typeof result !== "object")
    throw new TypeError();
  return JSON.parse(
    JSON.stringify(result, (key, value) => {
      for (const item of [key, value]) {
        if (
          typeof item === "string" &&
          (item.includes("\0") || /[\uD800-\uDFFF]/u.test(item))
        )
          throw new TypeError();
      }
      if (
        value === undefined ||
        (typeof value === "number" && !Number.isFinite(value))
      )
        throw new TypeError();
      return value;
    }),
  );
}

@Injectable()
export class ExecutionEngineService {
  constructor(
    @InjectRepository(WorkflowRunEntity)
    private readonly runs: Repository<WorkflowRunEntity>,
  ) {}

  // The published-version foreign key protects the execution snapshot.
  async enqueue(versionId: string, input: Json = null) {
    const run = this.runs.create();
    run.versionId = versionId;
    run.input = input;
    run.queuedAt = new Date();
    return this.runs.save(run);
  }

  private claim(runId: string, executors: Executors) {
    return this.runs.manager.transaction(async (manager) => {
      const run = await lockRun(manager, runId);
      await recordTransition(manager, run, "start");
      const nodes = await manager.find(WorkflowNodeEntity, {
        where: { versionId: run.versionId },
        relations: { outgoing: true },
        order: {
          nodeKey: "ASC",
          outgoing: { targetKey: "ASC", sourcePort: "ASC", targetPort: "ASC" },
        },
      });
      try {
        return { run, schedule: plan(nodes, executors) };
      } catch (error) {
        if (!(error instanceof GraphError || error instanceof InvalidPlan))
          throw error;
        run.errorMessage = error.message;
        await recordTransition(manager, run, "fail");
        return { run, schedule: null };
      }
    });
  }

  async execute(
    runId: string,
    executors: Executors,
  ): Promise<WorkflowRunEntity> {
    const { run: claimed, schedule } = await this.claim(runId, executors);
    if (!schedule) return claimed;
    const { graph, order } = schedule;
    const pending = new Set(graph.roots());
    const inputs = new Map<string, NodeContext["inputs"]>();
    const leaves = new Map<string, Outputs>();
    for (const { node, execute } of order) {
      const { nodeKey, config } = node;
      if (!pending.delete(nodeKey)) continue;
      const started = await this.runs.manager.transaction(async (manager) => {
        const run = await lockRun(manager, runId);
        if (run.status !== "running") return run;
        const attempt = manager.create(NodeAttemptEntity, {
          runId,
          versionId: run.versionId,
          nodeKey,
          attempt: 1,
          status: attemptMachine.initial,
          startedAt: new Date(),
        });
        return manager.save(attempt);
      });
      if (started instanceof WorkflowRunEntity) return started;

      // No row lock is held while a node handler runs.
      let output: Outputs | undefined;
      try {
        output = snapshot(
          await execute({
            runId,
            nodeKey,
            config,
            input: structuredClone(claimed.input) as Json,
            inputs: structuredClone(inputs.get(nodeKey) ?? []),
          }),
        );
      } catch {
        // Handler errors may contain credentials or user data.
      }

      const run = await this.runs.manager.transaction(async (manager) => {
        const current = await lockRun(manager, runId);
        const at = new Date();
        if (current.status !== "running") {
          started.applyEvent("cancel", at);
          await manager.save(started);
          return current;
        }
        if (output === undefined) {
          started.applyEvent("fail", at);
          started.errorMessage = "Node execution failed.";
          await manager.save(started);
          current.errorMessage = `Node execution failed at ${nodeKey}.`;
          return recordTransition(manager, current, "fail", { nodeKey }, at);
        }
        started.applyEvent("succeed", at);
        started.output = output;
        await manager.save(started);
        if (!node.outgoing.length) leaves.set(nodeKey, output);
        for (const { sourcePort, targetKey, targetPort } of node.outgoing) {
          if (!Object.hasOwn(output, sourcePort)) continue;
          pending.add(targetKey);
          const values = inputs.get(targetKey) ?? [];
          values.push({
            port: targetPort,
            source: nodeKey,
            value: output[sourcePort],
          });
          inputs.set(targetKey, values);
        }
        if (!pending.size) {
          current.output = Object.fromEntries(leaves);
          return recordTransition(manager, current, "succeed", {}, at);
        }
        return current;
      });
      if (run.status !== "running") return run;
    }
    throw new Error("Execution ended without a terminal state.");
  }
}
