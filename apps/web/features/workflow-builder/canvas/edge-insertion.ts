import { graphIssues, type PlaygroundKind } from "@workflow/contracts";
import {
  definitions,
  inputPorts,
  isTrigger,
  outputPorts,
  ports,
} from "@workflow/node-definitions";
import { type Draft, serialize, tile, wire } from "../model/graph";
import { overlapsTile } from "./alignment";

export const insertChoices = Object.values(definitions).flatMap(
  ({ type, name }) =>
    isTrigger(type)
      ? []
      : outputPorts(type).map(({ id: port, label }) => ({
          kind: type,
          port,
          label: port === "out" ? name : `${name} → ${label}`,
        })),
);

export function splitEdge(
  draft: Draft,
  edgeId: string,
  kind: PlaygroundKind,
  port: string,
  id: string,
) {
  const index = draft.edges.findIndex((e) => e.id === edgeId);
  const edge = draft.edges[index];
  if (!edge || isTrigger(kind) || !ports(kind).includes(port)) return;
  const from = draft.nodes.find((n) => n.id === edge.source)?.position;
  const to = draft.nodes.find((n) => n.id === edge.target)?.position;
  if (!from || !to || draft.nodes.length >= 40 || draft.edges.length >= 80)
    return;

  // Open a column on tight left-to-right routes. Keep other columns aligned.
  const gap = to.x - from.x;
  const shift =
    gap > 0 && Math.abs(to.y - from.y) < 220 ? Math.max(0, 508 - gap) : 0;
  const nodes = draft.nodes.map((n) =>
    shift && n.position.x >= to.x
      ? { ...n, position: { ...n.position, x: n.position.x + shift } }
      : n,
  );
  const x = (from.x + to.x + shift) / 2;
  let y = (from.y + to.y) / 2;
  while (nodes.some((n) => overlapsTile(n, x, y))) y += 128;
  nodes.push(tile(kind, id, x, y));
  // Merge resolves collisions in input order. Replace the edge in place.
  const edges = [...draft.edges];
  edges.splice(
    index,
    1,
    wire(edge.source, id, edge.sourceHandle ?? "out", inputPorts(kind)[0].id),
    wire(id, edge.target, port, edge.targetHandle ?? "in"),
  );
  if (graphIssues(serialize({ name: draft.name, nodes, edges }), true).length)
    return;
  return { nodes, edges };
}
