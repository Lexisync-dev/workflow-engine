import type {
  PlaygroundGraph,
  PlaygroundKind,
  PlaygroundNode,
  PlaygroundResult,
} from "@workflow/contracts";
import { DirectedGraph } from "@workflow/graph";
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
  manual: {
    name: "Manual trigger",
    icon: MousePointerClick,
    color: "#7651df",
    defaults: { json: '{\n  "total": 240\n}' },
    hint: "Start a run with a JSON object.",
  },
  set: {
    name: "Set field",
    icon: Variable,
    color: "#167cc2",
    defaults: { field: "queue", value: "priority" },
    hint: "Add or replace a field. Values can be plain text or JSON.",
  },
  math: {
    name: "Math",
    icon: Calculator,
    color: "#c36712",
    defaults: { field: "total", operator: "multiply", value: "2" },
    hint: "Update a numeric field in the incoming object.",
  },
  condition: {
    name: "Condition",
    icon: GitBranch,
    color: "#118269",
    defaults: { field: "total", operator: "gte", value: "150" },
    hint: "Route data to Yes or No. Use numbers for range comparisons.",
  },
  merge: {
    name: "Merge",
    icon: Merge,
    color: "#b13e89",
    defaults: {},
    hint: "Combine active inputs. Later values replace earlier fields with the same name.",
  },
  output: {
    name: "Output",
    icon: Braces,
    color: "#46546d",
    defaults: {},
    hint: "Inspect the final object for this branch.",
  },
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
export const ports = (kind: PlaygroundKind) =>
  kind === "condition" ? ["yes", "no"] : kind === "output" ? [] : ["out"];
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
