import { graphIssues, type PlaygroundKind } from "@workflow/contracts";
import { definitions, isTrigger, ports } from "@workflow/node-definitions";
import { type Draft, serialize, tile, wire } from "./graph";

export const insertChoices = Object.values(definitions).flatMap(
  ({ type, name }) =>
    isTrigger(type)
      ? []
      : ports(type).map((port) => ({
          kind: type,
          port,
          label:
            port === "out"
              ? name
              : `${name} → ${port === "yes" ? "Yes" : "No"}`,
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
  while (
    nodes.some(
      (n) =>
        Math.abs(n.position.x - x) < 210 && Math.abs(n.position.y - y) < 110,
    )
  )
    y += 128;
  nodes.push(tile(kind, id, x, y));
  // Merge resolves collisions in input order. Replace the edge in place.
  const edges = [...draft.edges];
  edges.splice(
    index,
    1,
    wire(edge.source, id, edge.sourceHandle ?? "out"),
    wire(id, edge.target, port),
  );
  if (graphIssues(serialize({ name: draft.name, nodes, edges }), true).length)
    return;
  return { nodes, edges };
}
