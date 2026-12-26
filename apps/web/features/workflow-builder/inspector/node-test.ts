import {
  graphIssues,
  type PlaygroundGraph,
  type PlaygroundKind,
} from "@workflow/contracts";
import { validateTriggerInput } from "@workflow/node-definitions";
import { upstreamNodes } from "../expressions/expression-editor";
import { type Draft, serialize, type Tile } from "../model/graph";

// Explicitly opt in only local, single-input nodes. The server independently
// checks every handler against its preview registry and rolls back the run.
const supported = new Set<PlaygroundKind>([
  "set",
  "math",
  "filter",
  "sort",
  "limit",
  "splitOut",
  "removeDuplicates",
  "groupBy",
  "flatten",
  "dateTime",
  "text",
  "aggregate",
  "loopOverItems",
  "condition",
  "switch",
  "output",
  "stopAndError",
]);
export function nodeTestGraph(node: Tile, value: unknown): PlaygroundGraph {
  const { kind, config } = node.data;
  if (!supported.has(kind))
    throw Error("This node requires a workflow run or full workflow test.");
  if (config.onError === "route")
    throw Error("Test the workflow to include its error route.");
  const input = validateTriggerInput(value);
  const source = node.id === "sample" ? "fixture" : "sample";
  const graph: PlaygroundGraph = {
    nodes: [
      { id: source, kind: "manual", config: { json: JSON.stringify(input) } },
      { id: node.id, kind, config },
    ],
    edges: [{ source, target: node.id, sourcePort: "out" }],
  };
  const [issue] = graphIssues(graph);
  if (issue) throw Error(issue.message);
  return graph;
}

// Preview the dependency graph only. Never dispatch workers or execute sibling branches.
export function testThroughGraph(
  id: string,
  draft: Pick<Draft, "nodes" | "edges">,
  sample: string,
): PlaygroundGraph {
  const ids = new Set([id, ...upstreamNodes(id, draft).map((n) => n.id)]);
  const graph = serialize({
    name: "Preview",
    nodes: draft.nodes.filter((n) => ids.has(n.id)),
    edges: draft.edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
  });
  const manual = graph.nodes.find((n) => n.kind === "manual");
  if (!manual)
    throw Error("Testing previous steps requires a connected manual trigger.");
  for (const n of graph.nodes) {
    if (
      !supported.has(n.kind) &&
      !["manual", "merge", "join", "append"].includes(n.kind)
    )
      throw Error(
        "This path contains a node that cannot run in a local preview.",
      );
  }
  manual.config = { ...manual.config, json: sample };
  const [issue] = graphIssues(graph);
  if (issue) throw Error(issue.message);
  return graph;
}

// Replace a pinned boundary in the temporary preview only. Never replay the
// boundary handler, its ancestors or unrelated branches.
export function pinnedPath(
  id: string,
  draft: Pick<Draft, "nodes" | "edges">,
  pin: string,
  value: unknown,
) {
  const path = new Set<string>();
  let cursor = id;
  while (cursor !== pin) {
    const inputs = draft.edges.filter((e) => e.target === cursor);
    if (path.has(cursor) || inputs.length !== 1)
      throw Error("Choose a pinned predecessor on a single-input path.");
    path.add(cursor);
    const edge = inputs[0];
    if (edge.source === pin && (edge.sourceHandle ?? "out") !== "out")
      throw Error("Choose a pinned node with a default output.");
    cursor = edge.source;
  }
  const trigger = draft.nodes.find((n) => n.id === pin);
  if (!trigger || !path.size) throw Error("Choose a pinned predecessor.");
  const sample = JSON.stringify(validateTriggerInput(value));
  return testThroughGraph(
    id,
    {
      nodes: [
        {
          ...trigger,
          data: {
            kind: "manual",
            config: { json: sample },
            label: "Pinned sample",
          },
        },
        ...draft.nodes.filter((n) => path.has(n.id)),
      ],
      edges: draft.edges.filter((e) => path.has(e.target)),
    },
    sample,
  );
}
