import type { DirectedGraph } from "@workflow/graph";
import { resolveInputs } from "../execution/input-resolver";
import { invokeNode } from "../execution/node-executor";
import { routeOutputs } from "../execution/output-router";
import type {
  Json,
  NodeContext,
  NodeExecutor,
  Outputs,
  WorkflowNode,
} from "../interfaces/node-context";
import { restoreCheckpoints } from "../recovery/checkpoints";
export function createSchedule(
  graph: DirectedGraph,
  steps: ReadonlyMap<
    string,
    { node: WorkflowNode; execute: NodeExecutor; rank: number }
  >,
  runId: string,
  input: Json,
  completed: ReadonlyMap<string, Outputs>,
  resumeAt?: string,
) {
  const ready = graph.roots();
  let cursor = 0;
  const remaining = new Map<string, number>();
  for (const key of steps.keys())
    remaining.set(key, graph.predecessors(key).length);
  const inputs = new Map<string, NodeContext["inputs"]>();
  const outputs = new Map<string, Outputs>();
  const leaves = new Map<string, Outputs>();
  let resolved = 0;

  const release = (key: string) => {
    resolved++;
    for (const child of graph.successors(key)) {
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
  const rank = (key: string) => steps.get(key)?.rank ?? 0;

  const schedule = {
    next: () => {
      skipInactive();
      if (cursor === ready.length) return;
      const nodeKey = ready[cursor++];
      const step = steps.get(nodeKey);
      if (!step) throw new Error("Unknown scheduled node.");
      const values = resolveInputs(inputs, nodeKey, rank);
      let ancestors: Set<string> | undefined;
      const getNodeOutput = (id: string) => {
        ancestors ??= new Set(graph.ancestors(nodeKey));
        if (!ancestors.has(id)) return;
        return structuredClone(outputs.get(id));
      };
      return {
        nodeKey,
        node: step.node,
        debugInputs: values.length ? values.map((v) => v.value) : [input],
        invoke: (attempt: number) =>
          invokeNode(
            step.execute,
            {
              runId,
              nodeKey,
              attempt,
              config: step.node.config,
              input,
              inputs: values,
            },
            getNodeOutput,
          ),
        complete: (output: Outputs) => {
          outputs.set(nodeKey, output);
          if (!step.node.outgoing.length) leaves.set(nodeKey, output);
          routeOutputs(inputs, step.node, output);
          release(nodeKey);
          skipInactive();
          if (resolved === steps.size)
            return Object.fromEntries(
              [...leaves].sort(([a], [b]) => rank(a) - rank(b)),
            );
        },
      };
    },
  };

  return restoreCheckpoints(schedule, completed, resumeAt);
}
