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

export { canLinkChain as canLink, orderChain as chain } from "@workflow/graph";
