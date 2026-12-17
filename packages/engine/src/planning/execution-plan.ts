import { InvalidPlan } from "../errors/invalid-plan";
import type {
  Executors,
  Json,
  NodeExecutor,
  Outputs,
  WorkflowNode,
} from "../interfaces/node-context";
import { createSchedule } from "./scheduler";

export { InvalidPlan } from "../errors/invalid-plan";
export type * from "../interfaces/node-context";

import { DirectedGraph, GraphError } from "@workflow/graph";

export { GraphError };

export class ExecutionPlan {
  private readonly graph: DirectedGraph;
  private readonly steps = new Map<
    string,
    {
      node: WorkflowNode;
      execute: NodeExecutor;
      rank: number;
    }
  >();

  constructor(nodes: readonly WorkflowNode[], executors: Executors) {
    if (!nodes.length) throw new InvalidPlan("Workflow has no nodes.");
    const byId = new Map(
      nodes.map(({ nodeKey, kind, config, outgoing }) => [
        nodeKey,
        {
          nodeKey,
          kind,
          config: structuredClone(config),
          outgoing: outgoing.map(({ targetKey, sourcePort, targetPort }) => ({
            targetKey,
            sourcePort,
            targetPort,
          })),
        },
      ]),
    );
    this.graph = new DirectedGraph(
      nodes.map((n) => n.nodeKey),
      nodes.flatMap((node) =>
        node.outgoing.map((edge) => ({
          source: node.nodeKey,
          target: edge.targetKey,
          sourcePort: edge.sourcePort,
          targetPort: edge.targetPort,
        })),
      ),
    );
    this.graph.topologicalSort().forEach((key, rank) => {
      const node = byId.get(key) as WorkflowNode;
      if (
        !Object.hasOwn(executors, node.kind) ||
        typeof executors[node.kind] !== "function"
      )
        throw new InvalidPlan(`Unsupported node kind: ${node.kind}`);
      this.steps.set(key, { node, execute: executors[node.kind], rank });
    });
  }

  schedule(
    runId: string,
    input: Json,
    completed: ReadonlyMap<string, Outputs> = new Map(),
    resumeAt?: string,
  ) {
    return createSchedule(
      this.graph,
      this.steps,
      runId,
      input,
      completed,
      resumeAt,
    );
  }
}
