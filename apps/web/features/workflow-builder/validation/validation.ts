import {
  connectionIssue,
  graphIssues,
  type PlaygroundGraph,
} from "@workflow/contracts";
import { type Draft, serialize } from "../model/graph";

export function validateCanvas(nodes: Draft["nodes"], edges: Draft["edges"]) {
  const graph = serialize({ name: "", nodes, edges });
  const issues = graphIssues(graph);
  const byNode = new Map<string, string[]>();
  const invalidEdges = new Set<string>();
  for (const issue of issues) {
    if (issue.nodeId)
      byNode.set(issue.nodeId, [
        ...(byNode.get(issue.nodeId) ?? []),
        issue.message,
      ]);
    if (issue.edgeIndex !== undefined)
      invalidEdges.add(edges[issue.edgeIndex].id);
  }
  return {
    graph,
    issues,
    byNode,
    invalidEdges,
    canSave: !issues.some((i) => i.blocksSave),
    valid: issues.length === 0,
  };
}
export type CanvasValidation = ReturnType<typeof validateCanvas>;
type Endpoint = {
  nodeId: string;
  type: "source" | "target";
  id?: string | null | undefined;
};
export function handleIssue(
  graph: PlaygroundGraph,
  from: Endpoint,
  to: Endpoint,
) {
  if (from.type === to.type) return "Connect an output to an input.";
  const [output, input] = from.type === "source" ? [from, to] : [to, from];
  return connectionIssue(graph, {
    source: output.nodeId,
    target: input.nodeId,
    sourcePort: output.id ?? "out",
    targetPort: input.id ?? "in",
  });
}
