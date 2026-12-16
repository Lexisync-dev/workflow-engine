import { DirectedGraph, type GraphEdge, GraphError } from "./graph";

export {
  DirectedGraph,
  type GraphEdge,
  GraphError,
  type GraphErrorCode,
} from "./graph";

/** Preserve application-specific node data when converting a chain to a list. */
export function orderChain<T extends { id: string }>(
  nodes: readonly T[],
  edges: readonly GraphEdge[],
): T[] | null {
  try {
    const graph = new DirectedGraph(
      nodes.map((n) => n.id),
      edges,
    );
    const order = graph.linearOrder();
    if (!order) return null;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return order.map((id) => byId.get(id) as T);
  } catch (error) {
    if (error instanceof GraphError) return null;
    throw error;
  }
}

export function chainEdges(ids: readonly string[]): GraphEdge[] {
  return ids.slice(1).map((target, i) => ({ source: ids[i], target }));
}

/** While editing, separate chains are allowed until the user connects them. */
export function canLinkChain(
  edges: readonly GraphEdge[],
  source: string,
  target: string,
) {
  if (
    source === target ||
    edges.some((e) => e.source === source || e.target === target)
  )
    return false;
  const ids = new Set([source, target]);
  for (const edge of edges) {
    ids.add(edge.source);
    ids.add(edge.target);
  }
  try {
    const graph = new DirectedGraph([...ids], edges);
    return !graph.wouldCreateCycle(source, target);
  } catch (error) {
    if (error instanceof GraphError) return false;
    throw error;
  }
}
