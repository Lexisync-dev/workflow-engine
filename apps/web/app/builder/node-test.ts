import {
  graphIssues,
  type PlaygroundGraph,
  type PlaygroundKind,
} from "@workflow/contracts";
import { validateTriggerInput } from "@workflow/node-definitions";
import { upstreamNodes } from "./expression-editor";
import { type Draft, serialize, type Tile } from "./graph";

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
