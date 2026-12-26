import type {
  CanvasAnnotation,
  PlaygroundDraft,
  PlaygroundGraph,
  PlaygroundKind,
} from "@workflow/contracts";
import { CanvasAnnotationsSchema, pruneGroups } from "@workflow/contracts";
import {
  definitions,
  inputPorts,
  isTrigger,
  ports,
  validateNode,
} from "@workflow/node-definitions";
import type { Edge, Node } from "@xyflow/react";
import { overlapsTile, tileHeight } from "../canvas/alignment";

export type Tile = Node<
  { kind: PlaygroundKind; label: string; config: Record<string, string> },
  "workflow"
>;
export type Draft = {
  annotations?: CanvasAnnotation[];
  name: string;
  nodes: Tile[];
  edges: Edge[];
};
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
  targetHandle = "in",
): Edge {
  return {
    id: `${source}:${sourceHandle}:${target}${targetHandle === "in" ? "" : `:${targetHandle}`}`,
    source,
    target,
    sourceHandle,
    targetHandle,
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
    edges: edges.map(({ source, target, sourceHandle, targetHandle }) => ({
      source,
      target,
      sourcePort: sourceHandle ?? "out",
      ...(targetHandle && targetHandle !== "in"
        ? { targetPort: targetHandle }
        : {}),
    })),
  };
}

// Persist only the graph and user edits. React Flow dimensions and selection belong to the view.
export function cleanDraft({ name, nodes, edges, annotations }: Draft): Draft {
  return {
    ...(annotations?.length ? { annotations } : {}),
    name,
    nodes: nodes.map(({ id, position, data }) => ({
      id,
      type: "workflow",
      position,
      data,
    })),
    edges: edges.map((e) =>
      wire(e.source, e.target, e.sourceHandle ?? "out", e.targetHandle ?? "in"),
    ),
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
    const target = draft.nodes.find((n) => n.id === edge.target);
    const source = draft.nodes.find((n) => n.id === edge.source);
    if (
      !source ||
      !target ||
      !inputPorts(target.data.kind).some(
        (p) => p.id === (edge.targetHandle ?? "in"),
      ) ||
      !ports(source.data.kind, source.data.config).includes(
        edge.sourceHandle ?? "out",
      )
    )
      throw Error("Invalid connection");
  }
  if (draft.annotations !== undefined) {
    const items = CanvasAnnotationsSchema.parse(draft.annotations);
    draft.annotations = pruneGroups(items, draft.nodes);
  }
  return cleanDraft(draft);
}

export function toDraft(draft: Draft): PlaygroundDraft {
  return {
    name: draft.name.trim(),
    annotations: draft.annotations ?? [],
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
    ...(draft.annotations?.length ? { annotations: draft.annotations } : {}),
    nodes: draft.nodes.map(({ id, kind, label, config, x, y }) => ({
      id,
      type: "workflow",
      position: { x, y },
      data: { kind, label, config },
    })),
    edges: draft.edges.map(({ source, target, sourcePort, targetPort }) =>
      wire(source, target, sourcePort, targetPort),
    ),
  };
}

export type NodeGroup = Pick<Draft, "nodes" | "edges">;

export function selectedGroup({ nodes, edges }: NodeGroup): NodeGroup {
  const selected = nodes.filter((n) => n.selected);
  const ids = new Set(selected.map((n) => n.id));
  return {
    nodes: selected,
    edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
  };
}

export function insertionIssue(draft: NodeGroup, group: NodeGroup) {
  if (draft.nodes.length + group.nodes.length > 40)
    return "This selection would exceed 40 nodes.";
  if (draft.edges.length + group.edges.length > 80)
    return "This selection would exceed 80 connections.";
  if (
    group.nodes.some((n) => isTrigger(n.data.kind)) &&
    draft.nodes.some((n) => isTrigger(n.data.kind))
  )
    return "A workflow can only have one trigger. Deselect it before copying.";
}

export function duplicateGroup(
  group: NodeGroup,
  existing: Tile[],
  makeId: () => string = () => crypto.randomUUID(),
  at?: Tile["position"],
): NodeGroup {
  const ids = new Map(group.nodes.map((n) => [n.id, makeId()]));
  function copiedId(id: string) {
    const copy = ids.get(id);
    if (!copy) throw new Error("Missing node in copied selection.");
    return copy;
  }
  const dx = at ? at.x - Math.min(...group.nodes.map((n) => n.position.x)) : 0;
  let offset = at
    ? at.y - Math.min(...group.nodes.map((n) => n.position.y))
    : 128;
  while (
    group.nodes.some((node) =>
      existing.some((n) =>
        overlapsTile(
          n,
          node.position.x + dx,
          node.position.y + offset,
          tileHeight(node),
        ),
      ),
    )
  )
    offset += 128;
  const nodes = group.nodes.map(({ id, position, data }) => {
    const { kind, label } = data;
    const copy = tile(
      kind,
      copiedId(id),
      position.x + dx,
      position.y + offset,
      `${(label.trim() || definitions[kind].name).slice(0, 115)} copy`,
    );
    const config = { ...data.config };
    if (config.valueMode === "expression" && config.value) {
      config.value = config.value.replace(
        /(\{\{\s*\$node\[(["']))([a-zA-Z0-9_-]+)(\2\]\.json)/g,
        (match, prefix, _quote, ref, suffix) =>
          ids.has(ref) ? prefix + ids.get(ref) + suffix : match,
      );
    }
    copy.data.config = config;
    return copy;
  });
  const edges = group.edges.map((e) =>
    wire(
      copiedId(e.source),
      copiedId(e.target),
      e.sourceHandle ?? "out",
      e.targetHandle ?? "in",
    ),
  );
  return { nodes, edges };
}
