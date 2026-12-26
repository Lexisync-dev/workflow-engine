import { inputPorts, ports } from "@workflow/node-definitions";
import type { Tile } from "../model/graph";

type Axis = "x" | "y";
type Point = Tile["position"];
export type Guide = { axis: Axis; at: number; start: number; end: number };
export type Arrangement = "horizontal" | "vertical" | "row" | "column";

// React Flow measurements are absent until a tile mounts and after undo.
export const tileSize = { x: 204, y: 88 };
export function portHeight(count: number) {
  return Math.max(tileSize.y, count * 28);
}
export function tileHeight(node: Tile) {
  if (node.measured?.height !== undefined) return node.measured.height;
  return node.data
    ? portHeight(
        Math.max(
          inputPorts(node.data.kind).length,
          ports(node.data.kind, node.data.config).length,
        ),
      )
    : tileSize.y;
}
export function overlapsTile(
  node: Tile,
  x: number,
  y: number,
  height = tileSize.y,
) {
  return (
    Math.abs(node.position.x - x) < 210 &&
    y + height + 22 > node.position.y &&
    node.position.y + tileHeight(node) + 22 > y
  );
}
function size(node: Tile, axis: Axis) {
  return axis === "x" ? (node.measured?.width ?? tileSize.x) : tileHeight(node);
}

function bounds(nodes: Tile[], axis: Axis) {
  const start = Math.min(...nodes.map((n) => n.position[axis]));
  const end = Math.max(...nodes.map((n) => n.position[axis] + size(n, axis)));
  return { start, center: (start + end) / 2, end };
}

function nearest(moving: Tile[], fixed: Tile[], axis: Axis, range: number) {
  const cross = axis === "x" ? "y" : "x";
  const sources = moving.map((n) => bounds([n], axis));
  if (moving.length > 1) sources.push(bounds(moving, axis));
  let best: { delta: number; at: number; reference: Tile } | undefined;
  for (const node of fixed) {
    const target = bounds([node], axis);
    for (const source of sources) {
      for (const anchor of ["center", "start", "end"] as const) {
        const delta = target[anchor] - source[anchor];
        if (
          Math.abs(delta) <= range &&
          (!best || Math.abs(delta) < Math.abs(best.delta))
        )
          best = { delta, at: target[anchor], reference: node };
      }
    }
  }
  if (!best) return;
  const group = bounds(moving, cross);
  const target = bounds([best.reference], cross);
  return {
    delta: best.delta,
    guide: {
      axis,
      at: best.at,
      start: Math.min(group.start, target.start),
      end: Math.max(group.end, target.end),
    },
  };
}

// One translation for the entire drag, including when different members
// provide the closest horizontal and vertical matches.
export function snapNodes(moving: Tile[], fixed: Tile[], zoom: number) {
  const guides: Guide[] = [];
  const offset: Point = { x: 0, y: 0 };
  if (moving.length && zoom > 0) {
    for (const axis of ["x", "y"] as const) {
      const match = nearest(moving, fixed, axis, 6 / zoom);
      if (match) {
        offset[axis] = match.delta;
        guides.push(match.guide);
      }
    }
  }
  return { offset, guides };
}

export function snapDrag(nodes: Tile[], ids: Set<string>, zoom: number) {
  const moving = nodes.filter((n) => ids.has(n.id));
  const fixed = nodes.filter((n) => !ids.has(n.id));
  const { offset, guides } = snapNodes(moving, fixed, zoom);
  if (!offset.x && !offset.y) return { nodes, guides };
  return {
    guides,
    nodes: nodes.map((n) =>
      ids.has(n.id)
        ? {
            ...n,
            position: {
              x: n.position.x + offset.x,
              y: n.position.y + offset.y,
            },
          }
        : n,
    ),
  };
}

export function arrangeSelection(nodes: Tile[], mode: Arrangement) {
  const axis = mode === "horizontal" || mode === "row" ? "x" : "y";
  const cross = axis === "x" ? "y" : "x";
  const align = mode === "row" || mode === "column";
  const selected = nodes.filter((n) => n.selected);
  if (selected.length < (align ? 2 : 3)) return nodes;
  selected.sort(
    (a, b) =>
      a.position[axis] - b.position[axis] ||
      a.position[cross] - b.position[cross],
  );
  const first = selected[0].position[axis];
  const last = selected[selected.length - 1];
  const span = last.position[axis] + size(last, axis) - first;
  const used = selected.reduce((sum, n) => sum + size(n, axis), 0);
  // Preserve outer edges when possible. Give overlapping nodes room to breathe.
  const gap =
    span >= used
      ? (span - used) / (selected.length - 1)
      : axis === "x"
        ? 50
        : 40;
  const center = bounds(selected, cross).center;
  const positions = new Map<string, Point>();
  let cursor = first;
  for (const n of selected) {
    const position = { ...n.position, [axis]: cursor };
    if (align) position[cross] = center - size(n, cross) / 2;
    if (
      Math.abs(position.x - n.position.x) > 1e-6 ||
      Math.abs(position.y - n.position.y) > 1e-6
    )
      positions.set(n.id, position);
    cursor += size(n, axis) + gap;
  }
  if (!positions.size) return nodes;
  return nodes.map((n) => {
    const position = positions.get(n.id);
    return position ? { ...n, position } : n;
  });
}
