import type {
  PlaygroundDraft,
  PlaygroundGraph,
  PlaygroundKind,
} from "@workflow/contracts";
import { definitions, ports, validateNode } from "@workflow/node-definitions";
import type { Edge, Node } from "@xyflow/react";

export type Tile = Node<
  { kind: PlaygroundKind; label: string; config: Record<string, string> },
  "workflow"
>;
export type Draft = { name: string; nodes: Tile[]; edges: Edge[] };
export const draftKey = "workflow-builder:draft:v1";

export function tile(
  kind: PlaygroundKind,
  id: string,
  x: number,
  y: number,
  label: string = definitions[kind].name,
): Tile {
  return {
    id,
    type: "workflow",
    position: { x, y },
    data: { kind, label, config: { ...definitions[kind].defaults } },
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

export function example(): Draft {
  const standard = tile("set", "standard", 528, 208, "Standard order");
  standard.data.config.value = "standard";
  return {
    name: "Order routing",
    nodes: [
      tile("manual", "trigger", 0, 104),
      tile("condition", "check", 254, 104, "Check total"),
      tile("set", "priority", 528, 0, "Priority order"),
      standard,
    ],
    edges: [
      wire("trigger", "check"),
      wire("check", "priority", "yes"),
      wire("check", "standard", "no"),
    ],
  };
}

export function serialize({ nodes, edges }: Draft): PlaygroundGraph {
  return {
    nodes: nodes.map(({ id, data }) => ({
      id,
      kind: data.kind,
      config: data.config,
    })),
    edges: edges.map(({ source, target, sourceHandle }) => ({
      source,
      target,
      sourcePort: sourceHandle ?? "out",
    })),
  };
}

// Persist only the graph and user edits. React Flow dimensions and selection belong to the view.
export function cleanDraft({ name, nodes, edges }: Draft): Draft {
  return {
    name,
    nodes: nodes.map(({ id, position, data }) => ({
      id,
      type: "workflow",
      position,
      data,
    })),
    edges: edges.map((e) => wire(e.source, e.target, e.sourceHandle ?? "out")),
  };
}
export function restore(text: string): Draft {
  const draft = JSON.parse(text) as Draft;
  if (
    typeof draft.name !== "string" ||
    !Array.isArray(draft.nodes) ||
    !Array.isArray(draft.edges)
  )
    throw Error("Invalid draft");
  const ids = new Set<string>();
  for (const { id, data, position } of draft.nodes) {
    if (
      typeof data.kind !== "string" ||
      ids.has(id) ||
      !Object.hasOwn(definitions, data.kind) ||
      typeof data.label !== "string" ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y) ||
      !data.config ||
      Object.values(data.config).some((value) => typeof value !== "string")
    )
      throw Error("Invalid node");
    validateNode({ id, kind: data.kind, config: data.config }, true);
    ids.add(id);
  }
  for (const edge of draft.edges) {
    const source = draft.nodes.find((n) => n.id === edge.source);
    if (
      !source ||
      !ids.has(edge.target) ||
      !ports(source.data.kind).includes(edge.sourceHandle ?? "out")
    )
      throw Error("Invalid connection");
  }
  return cleanDraft(draft);
}

export function toDraft(draft: Draft): PlaygroundDraft {
  return {
    name: draft.name.trim(),
    nodes: draft.nodes.map(({ id, data, position }) => ({
      id,
      kind: data.kind,
      label: data.label,
      config: data.config,
      x: position.x,
      y: position.y,
    })),
    edges: serialize(draft).edges,
  };
}

export function fromDraft(draft: PlaygroundDraft): Draft {
  return {
    name: draft.name,
    nodes: draft.nodes.map(({ id, kind, label, config, x, y }) => ({
      id,
      type: "workflow",
      position: { x, y },
      data: { kind, label, config },
    })),
    edges: draft.edges.map(({ source, target, sourcePort }) =>
      wire(source, target, sourcePort),
    ),
  };
}

export function duplicateTile(node: Tile, nodes: Tile[], id: string): Tile {
  const { kind, label, config } = node.data;
  const x = node.position.x;
  let y = node.position.y + 128;
  while (
    nodes.some(
      (n) =>
        Math.abs(n.position.x - x) < 210 && Math.abs(n.position.y - y) < 110,
    )
  )
    y += 128;
  const copy = tile(
    kind,
    id,
    x,
    y,
    `${(label.trim() || definitions[kind].name).slice(0, 115)} copy`,
  );
  copy.data.config = { ...config };
  return copy;
}
