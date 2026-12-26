import {
  expressionSuggestions,
  type FieldCompletion,
} from "@workflow/expressions";
import { DirectedGraph, GraphError } from "@workflow/graph";
import type { Draft } from "../model/graph";

export function upstreamNodes(
  id: string,
  { nodes, edges }: Pick<Draft, "nodes" | "edges">,
) {
  const labels = new Map(nodes.map((n) => [n.id, n.data.label]));
  try {
    const graph = new DirectedGraph(
      [...labels.keys()],
      edges.map(({ source, target, sourceHandle, targetHandle }) => ({
        source,
        target,
        sourcePort: sourceHandle ?? "out",
        ...(targetHandle && targetHandle !== "in"
          ? { targetPort: targetHandle }
          : {}),
      })),
    );
    return graph
      .ancestors(id)
      .map((id) => ({ id, label: labels.get(id) ?? id }));
  } catch (error) {
    if (!(error instanceof GraphError)) throw error;
    return [];
  }
}

export function referenceOptions(
  id: string,
  graph: Pick<Draft, "nodes" | "edges">,
) {
  const upstream = upstreamNodes(id, graph);
  return {
    upstream,
    options: expressionSuggestions(upstream),
    ancestors: upstream.map((n) => n.id),
  };
}

export function insertReference(
  value: string,
  reference: string,
  start = value.length,
  end = start,
) {
  const text = value.slice(0, start) + reference + value.slice(end);
  // Leave the caret ready for a field path after an object reference.
  const caret =
    start + reference.length - (reference.endsWith(".id }}") ? 0 : 3);
  return { text, caret };
}

export function applyCompletion(value: string, item: FieldCompletion) {
  const before = value.slice(0, item.start) + item.insert;
  return {
    text: before + (item.close ? " }}" : "") + value.slice(item.end),
    caret: before.length,
  };
}
