import { DirectedGraph, GraphError } from "@workflow/graph";
import { portPosition, ports } from "@workflow/node-definitions";
import type { NodeGroup, Tile } from "../model/graph";
import { tileHeight, tileSize } from "./alignment";

type Slot = {
  rank: number;
  row: number;
  inputs: { source: Slot; bias: number }[];
  outputs: Slot[];
};

function slot(rank: number): Slot {
  return { rank, row: 0, inputs: [], outputs: [] };
}

function link(source: Slot, target: Slot, bias: number) {
  source.outputs.push(target);
  target.inputs.push({ source, bias });
}

function average(values: number[], fallback: number) {
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : fallback;
}

// Order neighboring layers by their connections. Bias siblings by the
// source handle so branches follow the configured port order.
function order(columns: Slot[][]) {
  const rows = Math.max(...columns.map((column) => column.length));
  function sweep(layers: Slot[][], forward: boolean) {
    for (const column of layers) {
      for (const item of column) {
        const neighbors = forward
          ? item.inputs.map(({ source, bias }) => source.row + bias)
          : item.outputs.map((child) => child.row);
        item.row = average(neighbors, item.row);
      }
      column.sort((a, b) => a.row - b.row);
      column.forEach((item, index) => {
        item.row = ((index + 0.5) * rows) / column.length - 0.5;
      });
    }
  }
  sweep(columns, true);
  sweep([...columns].reverse(), false);
  sweep(columns, true);

  // Center forks over their children and merges between their parents.
  // Clamp each adjustment between adjacent slots to keep rows disjoint.
  for (const layers of [[...columns].reverse(), columns]) {
    for (const column of layers) {
      column.forEach((item, index) => {
        const parents = item.inputs.map(({ source }) => source.row);
        const children = item.outputs.map((child) => child.row);
        const focus =
          children.length > 1
            ? children
            : parents.length > 1
              ? parents
              : [...parents, ...children];
        const low = index ? column[index - 1].row + 1 : 0;
        const high =
          index + 1 < column.length ? column[index + 1].row - 1 : rows - 1;
        item.row = Math.max(low, Math.min(high, average(focus, item.row)));
      });
    }
  }
  return rows;
}

function components(graph: DirectedGraph) {
  const seen = new Set<string>();
  const groups: Set<string>[] = [];
  for (const root of graph.roots()) {
    if (seen.has(root)) continue;
    const group = new Set([root]);
    // Walk both ways so roots sharing a merge belong to the same layout.
    for (const id of group) {
      seen.add(id);
      for (const next of [...graph.predecessors(id), ...graph.successors(id)])
        group.add(next);
    }
    groups.push(group);
  }
  return groups;
}

export function layoutWorkflow({ nodes, edges }: NodeGroup): Tile[] | null {
  if (nodes.length < 2) return nodes;
  const orderByNode = new Map(
    nodes.map((n) => [n.id, ports(n.data.kind, n.data.config)]),
  );
  const wires = edges.map(({ source, target, sourceHandle, targetHandle }) => ({
    source,
    target,
    sourcePort: sourceHandle ?? "out",
    ...(targetHandle && targetHandle !== "in"
      ? { targetPort: targetHandle }
      : {}),
  }));
  let graph: DirectedGraph;
  let layers: string[][];
  try {
    graph = new DirectedGraph(
      nodes.map((n) => n.id),
      wires,
    );
    layers = graph.executionLayers();
  } catch (error) {
    if (error instanceof GraphError) return null;
    throw error;
  }
  const dx =
    Math.max(tileSize.x, ...nodes.map((n) => n.measured?.width ?? 0)) + 76;
  const dy = Math.max(tileSize.y, ...nodes.map(tileHeight)) + 56;
  const positions = new Map<string, Tile["position"]>();
  let top = 0;
  const isolated: string[] = [];
  for (const group of components(graph)) {
    if (group.size === 1) {
      isolated.push(...group);
      continue;
    }
    const slots = new Map<string, Slot>();
    const columns = layers
      .map((layer, rank) =>
        layer
          .filter((id) => group.has(id))
          .map((id) => {
            const item = slot(rank);
            slots.set(id, item);
            return item;
          }),
      )
      .filter((column) => column.length);
    for (const wire of wires) {
      let source = slots.get(wire.source);
      const target = slots.get(wire.target);
      if (!source || !target) continue;
      const keys = orderByNode.get(wire.source) ?? [];
      const index = keys.indexOf(wire.sourcePort);
      let bias = index < 0 ? 0 : portPosition(index, keys.length) - 0.5;
      // Reserve space for wires that bypass one or more layers. These
      // temporary slots never enter the draft or change execution order.
      for (let rank = source.rank + 1; rank < target.rank; rank++) {
        const spacer = slot(rank);
        columns[rank].push(spacer);
        link(source, spacer, bias);
        source = spacer;
        bias = 0;
      }
      link(source, target, bias);
    }
    const rows = order(columns);
    for (const [id, item] of slots)
      positions.set(id, {
        x: item.rank * dx,
        y: Math.round(top + item.row * dy),
      });
    top += (rows + 0.5) * dy;
  }
  const width = Math.ceil(Math.sqrt(isolated.length));
  isolated.forEach((id, i) => {
    positions.set(id, {
      x: (i % width) * dx,
      y: top + Math.floor(i / width) * dy,
    });
  });
  let changed = false;
  const result = nodes.map((node) => {
    const position = positions.get(node.id);
    if (
      !position ||
      (position.x === node.position.x && position.y === node.position.y)
    )
      return node;
    changed = true;
    return { ...node, position };
  });
  return changed ? result : nodes;
}
