import { DirectedGraph, GraphError } from "@workflow/graph";
import {
  isExpression,
  isTrigger,
  ports,
  ValidationError,
  validateNode,
} from "@workflow/node-definitions";
import type {
  PlaygroundEdge,
  PlaygroundGraph,
  PlaygroundNode,
} from "@workflow/types";

export interface GraphIssue {
  message: string;
  nodeId?: string;
  edgeIndex?: number;
  blocksSave: boolean;
}

function invalidWire(
  from: PlaygroundNode | undefined,
  to: PlaygroundNode | undefined,
  port: string,
  edges: PlaygroundEdge[],
) {
  if (!from || !to) return "Connect two existing nodes.";
  if (from.id === to.id) return "A node cannot connect to itself.";
  if (isTrigger(to.kind)) return "A trigger cannot receive input.";
  if (from.kind === "output") return "An output node cannot send data.";
  if (!ports(from.kind, from.config).includes(port))
    return "Choose an available output port.";
  if (
    edges.some(
      (e) =>
        e.source === from.id && e.target === to.id && e.sourcePort === port,
    )
  )
    return "This connection already exists.";
  if (
    to.kind !== "merge" &&
    to.kind !== "append" &&
    edges.some((e) => e.target === to.id)
  )
    return "Use Merge for objects or Append Collections for collections.";
}

function buildDag(graph: PlaygroundGraph) {
  return new DirectedGraph(
    graph.nodes.map((n) => n.id),
    graph.edges.map(({ source, target, sourcePort }) => ({
      source,
      target,
      sourcePort,
    })),
  );
}

// Check a proposed wire without requiring the rest of the draft to be executable.
export function connectionIssue(graph: PlaygroundGraph, edge: PlaygroundEdge) {
  const { source, target, sourcePort } = edge;
  const to = graph.nodes.find((n) => n.id === target);
  const problem = invalidWire(
    graph.nodes.find((n) => n.id === source),
    to,
    sourcePort,
    graph.edges,
  );
  if (problem) return problem;
  if (graph.edges.length >= 80)
    return "A workflow can have up to 80 connections.";
  try {
    if (buildDag(graph).wouldCreateCycle(source, target))
      return "This connection would create a cycle.";
  } catch (error) {
    if (error instanceof GraphError)
      return "Repair the existing connections first.";
    throw error;
  }
}

export function graphIssues(
  graph: PlaygroundGraph,
  draft = false,
): GraphIssue[] {
  if (
    !Array.isArray(graph?.nodes) ||
    !Array.isArray(graph.edges) ||
    graph.nodes.length > 40 ||
    graph.edges.length > 80
  )
    return [
      { message: "Use 1–40 nodes and up to 80 connections.", blocksSave: true },
    ];
  const issues: GraphIssue[] = [];
  const nodes = new Map<string, PlaygroundNode>();
  for (const node of graph.nodes) {
    if (!node) return [{ message: "Invalid node.", blocksSave: true }];
    try {
      validateNode(node, true);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      return [{ nodeId: node.id, message: error.message, blocksSave: true }];
    }
    if (nodes.has(node.id))
      return [{ message: "Duplicate node ID.", blocksSave: true }];
    nodes.set(node.id, node);
  }
  const edges: PlaygroundEdge[] = [];
  for (const [edgeIndex, edge] of graph.edges.entries()) {
    const to = nodes.get(edge?.target);
    const message = invalidWire(
      nodes.get(edge?.source),
      to,
      edge?.sourcePort,
      edges,
    );
    if (!message) edges.push(edge);
    if (message)
      issues.push({ message, nodeId: to?.id, edgeIndex, blocksSave: true });
  }
  const dag = buildDag({ nodes: graph.nodes, edges });
  const cycle = dag.findCycle();
  if (cycle) {
    for (const [edgeIndex, edge] of graph.edges.entries()) {
      if (
        cycle.some(
          (id, i) => id === edge?.source && cycle[i + 1] === edge.target,
        )
      )
        issues.push({
          message: "Remove a connection in this cycle.",
          nodeId: edge.target,
          edgeIndex,
          blocksSave: true,
        });
    }
  }
  if (draft) return issues;
  const triggers = graph.nodes.filter((n) => isTrigger(n.kind));
  if (triggers.length !== 1)
    issues.push({
      message: "Add exactly one manual, webhook or schedule trigger.",
      blocksSave: false,
    });
  for (const node of nodes.values()) {
    if (!isTrigger(node.kind) && !edges.some((edge) => edge.target === node.id))
      issues.push({
        nodeId: node.id,
        message: "Connect this node to the trigger or an upstream node.",
        blocksSave: false,
      });
    try {
      validateNode(node, false);
      if (node.config.valueMode === "expression")
        isExpression(node.config, dag.ancestors(node.id));
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      issues.push({
        nodeId: node.id,
        message: error.message,
        blocksSave: false,
      });
    }
  }
  return issues;
}
