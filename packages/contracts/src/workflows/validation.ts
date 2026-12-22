import { DirectedGraph, GraphError } from "@workflow/graph";
import {
  inputPorts,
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
  targetPort = "in",
) {
  if (!from || !to) return "Connect two existing nodes.";
  if (from.id === to.id) return "A node cannot connect to itself.";
  if (isTrigger(to.kind)) return "A trigger cannot receive input.";
  const input = inputPorts(to.kind).find((p) => p.id === targetPort);
  if (!input) return "Choose an available input port.";
  if (from.kind === "output") return "An output node cannot send data.";
  if (!ports(from.kind, from.config).includes(port))
    return "Choose an available output port.";
  if (
    edges.some(
      (e) =>
        e.source === from.id &&
        e.target === to.id &&
        e.sourcePort === port &&
        (e.targetPort ?? "in") === targetPort,
    )
  )
    return "This connection already exists.";
  if (
    !input.multiple &&
    edges.some(
      (e) => e.target === to.id && (e.targetPort ?? "in") === targetPort,
    )
  )
    return input.id === "in"
      ? "Use Merge for objects or Append Collections for collections."
      : `${input.label} already has a connection.`;
}

function buildDag(graph: PlaygroundGraph) {
  return new DirectedGraph(
    graph.nodes.map((n) => n.id),
    graph.edges.map((e) => ({ ...e, targetPort: e.targetPort ?? "in" })),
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
    edge.targetPort,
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
      edge?.targetPort,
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
  const responses = graph.nodes.filter(
    (node) => node.kind === "respondToWebhook",
  );
  for (const [i, node] of responses.entries()) {
    if (triggers[0]?.kind !== "webhook" || i > 0)
      issues.push({
        nodeId: node.id,
        message: "Use one Respond to Webhook node with a Webhook Trigger.",
        blocksSave: false,
      });
  }
  if (triggers.length !== 1)
    issues.push({
      message: "Add exactly one manual, webhook, schedule or error trigger.",
      blocksSave: false,
    });
  for (const node of nodes.values()) {
    for (const input of inputPorts(node.kind))
      if (
        !edges.some(
          (edge) =>
            edge.target === node.id && (edge.targetPort ?? "in") === input.id,
        )
      )
        issues.push({
          nodeId: node.id,
          message:
            input.id !== "in"
              ? `Connect the ${input.label} input.`
              : "Connect this node to the trigger or an upstream node.",
          blocksSave: false,
        });
    try {
      validateNode(node, false);
      if (
        node.config.onError === "route" &&
        !edges.some(
          (edge) => edge.source === node.id && edge.sourcePort === "error",
        )
      )
        issues.push({
          nodeId: node.id,
          message: "Connect the Error output or change the error policy.",
          blocksSave: false,
        });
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
