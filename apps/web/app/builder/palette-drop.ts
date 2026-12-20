import type { PlaygroundKind } from "@workflow/contracts";
import { ports } from "@workflow/node-definitions";
import type { NodeGroup, Tile } from "./graph";

export type Point = Tile["position"];

export function centeredPosition(point: Point) {
  return { x: point.x - 102, y: point.y - 44 };
}

export function planDrop(
  graph: NodeGroup,
  kind: PlaygroundKind,
  edgeId?: string,
) {
  if (graph.nodes.length >= 40)
    return { type: "blocked", message: "40 node limit reached" } as const;
  if (!edgeId) {
    if (kind === "manual" && graph.nodes.some((n) => n.data.kind === "manual"))
      return {
        type: "blocked",
        message: "A manual trigger already exists",
      } as const;
    return { type: "canvas" } as const;
  }
  if (kind === "manual" || !ports(kind).length)
    return {
      type: "blocked",
      message: "This node cannot go between two nodes",
    } as const;
  if (graph.edges.length >= 80)
    return { type: "blocked", message: "80 connection limit reached" } as const;
  if (!graph.edges.some((e) => e.id === edgeId))
    return { type: "blocked", message: "Connection no longer exists" } as const;
  const outputs = ports(kind);
  return outputs.length > 1
    ? ({ type: "choose", edgeId } as const)
    : ({ type: "insert", edgeId, port: outputs[0] } as const);
}
