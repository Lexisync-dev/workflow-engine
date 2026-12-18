import { BadRequestException } from "@nestjs/common";
import type {
  PlaygroundDraft,
  PlaygroundGraph,
  PlaygroundNode,
} from "@workflow/contracts";
import { DraftMetadataSchema } from "@workflow/contracts";
import { DirectedGraph, GraphError } from "@workflow/graph";
import {
  checkJson,
  isExpression,
  parse,
  ports,
  ValidationError,
  validateTriggerInput as validateInput,
  validateNode,
} from "@workflow/node-definitions";

function invalid(message: string): never {
  throw new BadRequestException(message);
}
function validated<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ValidationError) invalid(e.message);
    throw e;
  }
}
export function validateTriggerInput(value: unknown) {
  return validated(() => validateInput(value));
}
export function resolveTriggerInput(
  run: { input: unknown; useRunInput: boolean },
  configured: unknown,
) {
  return validateTriggerInput(
    run.useRunInput || configured === undefined
      ? run.input
      : parse(String(configured)),
  );
}

export function validateDraft(body: PlaygroundDraft) {
  const metadata = DraftMetadataSchema.safeParse(body);
  if (!metadata.success) invalid(metadata.error.issues[0].message);
  validated(() => checkJson(body.name));
  validateGraph(body, true);
  for (const { label } of body.nodes) validated(() => checkJson(label));
}

export function validateGraph(graph: PlaygroundGraph, draft = false) {
  if (
    !Array.isArray(graph?.nodes) ||
    !Array.isArray(graph.edges) ||
    (!draft && !graph.nodes.length) ||
    graph.nodes.length > 40 ||
    graph.edges.length > 80
  )
    invalid("Use 1–40 nodes and up to 80 connections.");
  const nodes = new Map<string, PlaygroundNode>();
  for (const node of graph.nodes) {
    if (!node) invalid("Invalid node.");
    validated(() => validateNode(node, draft));
    if (nodes.has(node.id)) invalid("Duplicate node ID.");
    nodes.set(node.id, node);
  }
  if (!draft && graph.nodes.filter((n) => n.kind === "manual").length !== 1)
    invalid("Add exactly one manual trigger.");
  const incoming = new Set<string>();
  for (const edge of graph.edges) {
    const from = nodes.get(edge?.source);
    const to = nodes.get(edge?.target);
    if (
      !from ||
      !to ||
      to.kind === "manual" ||
      from.kind === "output" ||
      !ports(from.kind).includes(edge.sourcePort)
    )
      invalid("Invalid connection or output port.");
    if (incoming.has(to.id) && to.kind !== "merge")
      invalid("Use Merge to combine multiple inputs.");
    incoming.add(to.id);
  }
  try {
    const dag = new DirectedGraph(
      graph.nodes.map((n) => n.id),
      graph.edges.map(({ source, target, sourcePort }) => ({
        source,
        target,
        sourcePort,
      })),
    );
    dag.topologicalSort();
    if (!draft) {
      for (const node of graph.nodes) {
        if (node.config.valueMode === "expression")
          validated(() => isExpression(node.config, dag.ancestors(node.id)));
      }
    }
    if (!draft && dag.roots().length !== 1)
      invalid("Connect every node to the manual trigger.");
  } catch (error) {
    if (error instanceof GraphError)
      invalid("Remove cycles, duplicate IDs or duplicate connections.");
    throw error;
  }
}
