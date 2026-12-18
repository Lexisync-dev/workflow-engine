import type { PlaygroundKind } from "@workflow/contracts";
import type { Edge } from "@xyflow/react";
import { catalog } from "../../../lib/node-catalog";
import type { Draft, Tile } from "./graph";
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

import { type Template, templates } from "./drafts";

export function starter(vertical: boolean, template?: Template) {
  if (!template) return { nodes: [], edges: [] };
  const name = templates[template];
  if (template === "orders") return { name, ...example(vertical) };
  const totals = template === "totals";
  const input = tile(
    "manual",
    "input",
    0,
    0,
    totals ? "Order received" : "Customer received",
  );
  input.data.config.json = JSON.stringify(
    totals ? { total: 45, quantity: 3 } : { customer: { name: "Sam" } },
    null,
    2,
  );
  const transform = tile(
    totals ? "math" : "set",
    "transform",
    vertical ? 0 : 280,
    vertical ? 160 : 0,
    totals ? "Multiply by quantity" : "Set display name",
  );
  transform.data.config = {
    ...transform.data.config,
    field: totals ? "total" : "displayName",
    valueMode: "expression",
    value: totals ? "{{ $json.quantity }}" : "{{ $json.customer.name }}",
  };
  const output = tile(
    "output",
    "result",
    vertical ? 0 : 560,
    vertical ? 320 : 0,
  );
  return {
    name,
    nodes: [input, transform, output],
    edges: [wire(input.id, transform.id), wire(transform.id, output.id)],
  };
}
