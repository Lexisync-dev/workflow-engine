import type { Edge, Node } from "@xyflow/react";

export type Step = Node<{ prompt: string; vertical?: boolean }, "step">;

export function step(
  id: string,
  prompt: string,
  position: { x: number; y: number },
  vertical = false,
): Step {
  return { id, type: "step", position, data: { prompt, vertical } };
}
export function wire(source: string, target: string): Edge {
  return { source, target, id: `${source}-${target}` };
}

export function layout(index: number, vertical = false) {
  if (vertical) return { x: 0, y: index * 215 };
  return { x: index * 350, y: (index % 2) * 145 };
}

// The current API stores only a chain. Follow the wires, never screen coordinates.
export function chain(nodes: Step[], edges: Edge[]): Step[] | null {
  if (!nodes.length) return edges.length ? null : [];
  if (edges.length !== nodes.length - 1) return null;
  const incoming = new Set(edges.map((e) => e.target));
  const next = new Map(edges.map((e) => [e.source, e.target]));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const ordered: Step[] = [];
  let node = nodes.find((n) => !incoming.has(n.id));
  while (node && byId.delete(node.id)) {
    ordered.push(node);
    node = byId.get(next.get(node.id) ?? "");
  }
  return ordered.length === nodes.length ? ordered : null;
}

export function canLink(edges: Edge[], source: string, target: string) {
  if (edges.some((e) => e.source === source || e.target === target))
    return false;
  const next = new Map(edges.map((e) => [e.source, e.target]));
  let id: string | undefined = target;
  while (id) {
    if (id === source) return false;
    const previous = id;
    id = next.get(id);
    next.delete(previous);
  }
  return true;
}
