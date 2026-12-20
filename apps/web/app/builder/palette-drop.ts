import type { PlaygroundKind } from "@workflow/contracts";
import { ports } from "@workflow/node-definitions";
import { snapNodes, tileSize } from "./alignment";
import { type NodeGroup, type Tile, tile } from "./graph";

export type Point = Tile["position"];

export function centeredPosition(point: Point) {
  return { x: point.x - tileSize.x / 2, y: point.y - tileSize.y / 2 };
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

export function availablePosition(nodes: Tile[], { x, y }: Point) {
  while (
    nodes.some(
      (n) =>
        Math.abs(n.position.x - x) < 210 && Math.abs(n.position.y - y) < 110,
    )
  )
    y += 128;
  return { x, y };
}

export function palettePlacement(
  nodes: Tile[],
  kind: PlaygroundKind,
  point: Point,
  zoom: number,
) {
  const { x, y } = centeredPosition(point);
  const { offset, guides } = snapNodes(
    [tile(kind, "preview", x, y)],
    nodes,
    zoom,
  );
  const snapped = { x: x + offset.x, y: y + offset.y };
  const position = availablePosition(nodes, snapped);
  // The collision fallback moves the tile down, away from its target row.
  return {
    position,
    guides:
      position.y === snapped.y ? guides : guides.filter((g) => g.axis === "x"),
  };
}
