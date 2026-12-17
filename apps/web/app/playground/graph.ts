import type {
  PlaygroundGraph,
  PlaygroundKind,
  PlaygroundNode,
  PlaygroundResult,
} from "@workflow/contracts";
import { DirectedGraph } from "@workflow/graph";
import { definitions } from "@workflow/node-definitions";
import type { Edge, Node } from "@xyflow/react";
import {
  Braces,
  Calculator,
  GitBranch,
  Merge,
  MousePointerClick,
  Variable,
} from "lucide-react";

export const catalog = {
  manual: { ...definitions.manual, icon: MousePointerClick },
  set: { ...definitions.set, icon: Variable },
  math: { ...definitions.math, icon: Calculator },
  condition: { ...definitions.condition, icon: GitBranch },
  merge: { ...definitions.merge, icon: Merge },
  output: { ...definitions.output, icon: Braces },
};
export const kinds = Object.keys(catalog) as PlaygroundKind[];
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
export function tile(
  kind: PlaygroundKind,
  id: string,
  x: number,
  y: number,
  label: string = catalog[kind].name,
): Tile {
  return {
    id,
    type: "tile",
    position: { x, y },
    data: { id, kind, label, config: { ...catalog[kind].defaults } },
  };
}
export function wire(
  source: string,
  target: string,
  sourceHandle = "out",
): Edge {
  return {
    id: `${source}:${sourceHandle}:${target}`,
    source,
    target,
    sourceHandle,
    targetHandle: "in",
  };
}
export function example(vertical: boolean): Draft {
  const nodes = [
    tile("manual", "order", 0, 100, "Order received"),
    tile("condition", "check", 280, 100, "Check total"),
    tile("set", "priority", 590, 0, "Priority queue"),
    tile("set", "standard", 590, 200, "Standard queue"),
  ];
  nodes[3].data.config.value = "standard";
  if (vertical)
    nodes.forEach((node, i) => {
      node.position = { x: [112, 112, 0, 224][i], y: [0, 145, 320, 320][i] };
    });
  return {
    nodes,
    edges: [
      wire("order", "check"),
      wire("check", "priority", "yes"),
      wire("check", "standard", "no"),
    ],
  };
}
export function serialize(nodes: Tile[], edges: Edge[]): PlaygroundGraph {
  return {
    nodes: nodes.map(({ id, data: { kind, config } }) => ({
      id,
      kind,
      config,
    })),
    edges: edges.map(({ source, target, sourceHandle }) => ({
      source,
      target,
      sourcePort: sourceHandle ?? "out",
    })),
  };
}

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
