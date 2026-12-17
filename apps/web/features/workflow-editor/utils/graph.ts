import { serialize } from "./serialize";

export { example, tile, wire } from "./layout";
export { serialize } from "./serialize";

import type { PlaygroundNode, PlaygroundResult } from "@workflow/contracts";
import { DirectedGraph } from "@workflow/graph";
import type { Edge, Node } from "@xyflow/react";

export { catalog, kinds } from "../../../lib/node-catalog";
export type Tile = Node<
  Record<string, unknown> &
    PlaygroundNode & {
      label: string;
      status?: string;
      active?: boolean;
      vertical?: boolean;
    },
  "tile"
>;
export interface Draft {
  nodes: Tile[];
  edges: Edge[];
}
export const operators: Record<string, string> = {
  gte: "≥",
  lt: "<",
  equals: "=",
  add: "+",
  subtract: "−",
  multiply: "×",
};
export function detail({ kind, config: c }: PlaygroundNode) {
  switch (kind) {
    case "manual":
      return "JSON input";
    case "condition":
    case "math":
      return `${c.field} ${operators[c.operator]} ${c.value}`;
    case "set":
      return `${c.field} = ${c.value}`;
    case "merge":
      return "Combine objects";
    case "output":
      return "Final data";
  }
}
export { ports } from "@workflow/node-definitions";

import { ports } from "@workflow/node-definitions";
export function canConnect(
  nodes: Tile[],
  edges: Edge[],
  source: string,
  target: string,
  port: string,
) {
  const from = nodes.find((n) => n.id === source);
  const to = nodes.find((n) => n.id === target);
  if (
    !from ||
    !to ||
    !ports(from.data.kind).includes(port) ||
    to.data.kind === "manual"
  )
    return false;
  if (
    edges.some(
      (e) =>
        e.target === target &&
        (to.data.kind !== "merge" ||
          (e.source === source && e.sourceHandle === port)),
    )
  )
    return false;
  return !new DirectedGraph(
    nodes.map((n) => n.id),
    serialize(nodes, edges).edges,
  ).wouldCreateCycle(source, target);
}

export function usedEdge(result: PlaygroundResult | null, e: Edge) {
  const out = result?.attempts.find((a) => a.nodeKey === e.source)?.output;
  return !!out && Object.hasOwn(out, e.sourceHandle ?? "out");
}
