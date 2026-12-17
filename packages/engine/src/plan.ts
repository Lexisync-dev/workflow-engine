import { DirectedGraph, GraphError } from "@workflow/graph";

export { GraphError };

export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };
export type Outputs = Record<string, Json>;
export interface NodeContext {
  runId: string;
  attempt: number;
  nodeKey: string;
  config: Record<string, unknown>;
  input: Json;
  inputs: { port: string; source: string; value: Json }[];
}
export type NodeExecutor = (context: NodeContext) => Outputs | Promise<Outputs>;
export type Executors = Readonly<Record<string, NodeExecutor>>;

export interface WorkflowNode {
  nodeKey: string;
  kind: string;
  config: Record<string, unknown>;
  outgoing: readonly {
    targetKey: string;
    sourcePort: string;
    targetPort: string;
  }[];
}

export class InvalidPlan extends Error {}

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
    const ready = this.graph.roots();
    let cursor = 0;
    const remaining = new Map<string, number>();
    for (const key of this.steps.keys())
      remaining.set(key, this.graph.predecessors(key).length);
    const inputs = new Map<string, NodeContext["inputs"]>();
    const leaves = new Map<string, Outputs>();
    let resolved = 0;

    const release = (key: string) => {
      resolved++;
      for (const child of this.graph.successors(key)) {
        const count = (remaining.get(child) as number) - 1;
        remaining.set(child, count);
        if (!count) ready.push(child);
      }
    };

    // Skipped nodes still resolve dependencies, including long inactive chains.
    const skipInactive = () => {
      while (cursor < ready.length && !inputs.has(ready[cursor]))
        release(ready[cursor++]);
    };
    for (const root of ready) inputs.set(root, []);
    const rank = (key: string) => this.steps.get(key)?.rank ?? 0;

    const schedule = {
      next: () => {
        skipInactive();
        if (cursor === ready.length) return;
        const nodeKey = ready[cursor++];
        const step = this.steps.get(nodeKey);
        if (!step) throw new Error("Unknown scheduled node.");
        const values = inputs.get(nodeKey) ?? [];
        values.sort((a, b) => rank(a.source) - rank(b.source));
        inputs.delete(nodeKey);
        return {
          nodeKey,
          invoke: async (attempt: number) => {
            try {
              const execute = step.execute;
              return snapshot(
                await execute({
                  runId,
                  nodeKey,
                  attempt,
                  config: structuredClone(step.node.config),
                  input: structuredClone(input),
                  inputs: structuredClone(values),
                }),
              );
            } catch {
              // Handler exceptions can include secrets. Never persist their contents.
              return undefined;
            }
          },
          complete: (output: Outputs) => {
            if (!step.node.outgoing.length) leaves.set(nodeKey, output);
            for (const { sourcePort, targetKey, targetPort } of step.node
              .outgoing) {
              if (!Object.hasOwn(output, sourcePort)) continue;
              const incoming = inputs.get(targetKey) ?? [];
              incoming.push({
                port: targetPort,
                source: nodeKey,
                value: output[sourcePort],
              });
              inputs.set(targetKey, incoming);
            }
            release(nodeKey);
            skipInactive();
            if (resolved === this.steps.size)
              return Object.fromEntries(
                [...leaves].sort(([a], [b]) => rank(a) - rank(b)),
              );
          },
        };
      },
    };

    if (!completed.size && !resumeAt) return schedule;

    // Rebuild port routing from committed results before invoking any handlers.
    // A ready sibling can still be unfinished when another branch is cached.
    const waiting: NonNullable<ReturnType<typeof schedule.next>>[] = [];
    let restored = 0;
    while (restored < completed.size) {
      const step = schedule.next();
      if (!step) throw new InvalidPlan("Unreachable saved node output.");
      const output = completed.get(step.nodeKey);
      if (!output) {
        waiting.push(step);
        continue;
      }
      if (step.complete(output))
        throw new InvalidPlan("Running workflow has no unfinished nodes.");
      restored++;
    }
    // A failed branch may have unfinished siblings ahead of it in the ready queue.
    if (resumeAt) {
      let position = waiting.findIndex((s) => s.nodeKey === resumeAt);
      while (position < 0) {
        const step = schedule.next();
        if (!step) throw new InvalidPlan("Retry node is not ready.");
        waiting.push(step);
        if (step.nodeKey === resumeAt) position = waiting.length - 1;
      }
      waiting.unshift(...waiting.splice(position, 1));
    }
    let index = 0;
    return { next: () => waiting[index++] ?? schedule.next() };
  }
}
