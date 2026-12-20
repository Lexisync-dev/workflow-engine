import type { CanvasAnnotation } from "@workflow/contracts";
import { tileSize } from "./alignment";
import type { Tile } from "./graph";

export function annotationRect(item: CanvasAnnotation, nodes: Tile[]) {
  if (item.type === "note")
    return { x: item.x, y: item.y, width: item.width, height: item.height };
  const members = nodes.filter((n) => item.nodeIds.includes(n.id));
  if (!members.length) return;
  const x = Math.min(...members.map((n) => n.position.x)) - 24;
  const y = Math.min(...members.map((n) => n.position.y)) - 62;
  const right =
    Math.max(
      ...members.map((n) => n.position.x + (n.measured?.width ?? tileSize.x)),
    ) + 24;
  const bottom =
    Math.max(
      ...members.map((n) => n.position.y + (n.measured?.height ?? tileSize.y)),
    ) + 24;
  return { x, y, width: Math.max(254, right - x), height: bottom - y };
}

function canvasBoxes(nodes: Tile[], annotations: CanvasAnnotation[]) {
  const boxes = nodes.map((n) => ({
    ...n.position,
    width: n.measured?.width ?? tileSize.x,
    height: n.measured?.height ?? tileSize.y,
  }));
  for (const a of annotations) {
    const rect = annotationRect(a, nodes);
    if (rect) boxes.push(rect);
  }
  return boxes;
}

export const noteSize = { width: 264, height: 172 };

export function placeNote(
  center: Tile["position"],
  nodes: Tile[],
  items: CanvasAnnotation[],
) {
  const { width, height } = noteSize;
  const x = center.x - width / 2;
  const top = center.y - height / 2;
  const gap = 24;
  const blocked = canvasBoxes(nodes, items)
    .filter((b) => b.x < x + width + gap && b.x + b.width + gap > x)
    .map((b) => ({ start: b.y - gap - height, end: b.y + b.height + gap }));
  const candidates = [top, ...blocked.flatMap((b) => [b.start, b.end])];
  const y =
    candidates
      .sort((a, b) => Math.abs(a - top) - Math.abs(b - top))
      .find((y) => blocked.every((b) => y <= b.start || y >= b.end)) ?? top;
  return { x, y };
}

export function canvasBounds(nodes: Tile[], annotations: CanvasAnnotation[]) {
  const boxes = canvasBoxes(nodes, annotations);
  if (!boxes.length) return;
  const x = Math.min(...boxes.map((r) => r.x));
  const y = Math.min(...boxes.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((r) => r.x + r.width)) - x,
    height: Math.max(...boxes.map((r) => r.y + r.height)) - y,
  };
}

export function canGroup(nodes: Tile[], items: CanvasAnnotation[]) {
  const ids = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
  return (
    ids.size >= 2 &&
    items.length < 40 &&
    !items.some(
      (item) => item.type === "group" && item.nodeIds.some((id) => ids.has(id)),
    )
  );
}
