import { BadRequestException } from "@nestjs/common";
import type {
  PlaygroundDraft,
  PlaygroundGraph,
  PlaygroundKind,
  PlaygroundNode,
} from "@workflow/contracts";
import type { Executors, Json, NodeContext } from "@workflow/engine";
import { DirectedGraph, GraphError } from "@workflow/graph";

function invalid(message: string): never {
  throw new BadRequestException(message);
}
function object(value: unknown): value is Record<string, Json> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function parse(text: string): Json {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
function checkJson(value: Json, depth = 0) {
  if (depth > 12) invalid("Use JSON nested at most 12 levels deep.");
  if (
    typeof value === "string" &&
    (value.includes("\0") || /[\uD800-\uDFFF]/u.test(value))
  )
    invalid("Invalid character in JSON.");
  if (typeof value === "number" && !Number.isFinite(value))
    invalid("Enter a finite number.");
  if (value && typeof value === "object")
    for (const [key, item] of Object.entries(value)) {
      checkJson(key, depth + 1);
      checkJson(item, depth + 1);
    }
}

export function validateTriggerInput(input: unknown) {
  if (!object(input)) invalid("Manual trigger input must be a JSON object.");
  checkJson(input);
  return input;
}

export function triggerInput(
  run: { input: unknown; useRunInput: boolean },
  configured: unknown,
) {
  return validateTriggerInput(
    run.useRunInput || configured === undefined
      ? run.input
      : parse(String(configured)),
  );
}

const fields: Record<PlaygroundKind, string[]> = {
  manual: ["json"],
  set: ["field", "value"],
  math: ["field", "operator", "value"],
  condition: ["field", "operator", "value"],
  merge: [],
  output: [],
};

function validateNode({ id, kind, config }: PlaygroundNode, draft: boolean) {
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
    typeof kind !== "string" ||
    !Object.hasOwn(fields, kind)
  )
    invalid("Invalid node ID or unsupported node type.");
  if (
    !object(config) ||
    Object.keys(config).length !== fields[kind].length ||
    fields[kind].some((k) => typeof config[k] !== "string")
  )
    invalid(`Invalid settings for ${kind}.`);
  checkJson(config);
  if (draft) return;
  if (kind === "manual") {
    validateTriggerInput(parse(config.json));
  }
  if (
    fields[kind].includes("field") &&
    (!config.field.trim() || config.field.length > 80)
  )
    invalid("Enter a field name of up to 80 characters.");
  if (
    kind === "math" &&
    (!["add", "multiply", "subtract"].includes(config.operator) ||
      !config.value.trim() ||
      !Number.isFinite(Number(config.value)))
  )
    invalid("Choose a math operation and a finite number.");
  if (
    kind === "condition" &&
    !["gte", "lt", "equals"].includes(config.operator)
  )
    invalid("Choose a comparison.");
  if (kind === "set" || kind === "condition") {
    const value = parse(config.value);
    checkJson(value);
    if (
      kind === "condition" &&
      (config.operator === "equals"
        ? typeof value === "object" && value !== null
        : typeof value !== "number")
    )
      invalid("Use a number for ranges or a simple value for equality.");
  }
}

export function validateDraft(body: PlaygroundDraft) {
  if (
    typeof body?.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 120
  )
    invalid("Enter a workflow name of 1–120 characters.");
  checkJson(body.name);
  validateGraph(body, true);
  for (const { label, x, y } of body.nodes) {
    if (
      typeof label !== "string" ||
      label.length > 120 ||
      ![x, y].every((v) => Number.isFinite(v) && Math.abs(v) <= 1e7)
    )
      invalid("Invalid node label or position.");
    checkJson(label);
  }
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
    validateNode(node, draft);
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
      !(from.kind === "condition" ? ["yes", "no"] : ["out"]).includes(
        edge.sourcePort,
      )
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
    if (!draft && dag.roots().length !== 1)
      invalid("Connect every node to the manual trigger.");
  } catch (error) {
    if (error instanceof GraphError)
      invalid("Remove cycles, duplicate IDs or duplicate connections.");
    throw error;
  }
}

function data({ inputs }: NodeContext) {
  const item = inputs[0]?.value;
  if (!object(item)) throw new TypeError();
  return item;
}
export const handlers: Executors = {
  manual: ({ config }) => ({ out: parse(String(config.json)) }),
  set: (ctx) => ({
    out: {
      ...data(ctx),
      [String(ctx.config.field)]: parse(String(ctx.config.value)),
    },
  }),
  math: (ctx) => {
    const item = data(ctx);
    const field = String(ctx.config.field);
    const current = item[field];
    const operand = Number(ctx.config.value);
    if (typeof current !== "number") throw new TypeError();
    const value =
      ctx.config.operator === "multiply"
        ? current * operand
        : ctx.config.operator === "add"
          ? current + operand
          : current - operand;
    return { out: { ...item, [field]: value } };
  },
  condition: (ctx) => {
    const item = data(ctx);
    const actual = item[String(ctx.config.field)];
    const expected = parse(String(ctx.config.value));
    const op = ctx.config.operator;
    if (
      op !== "equals" &&
      (typeof actual !== "number" || typeof expected !== "number")
    )
      throw new TypeError();
    const pass =
      op === "equals"
        ? actual === expected
        : op === "gte"
          ? Number(actual) >= Number(expected)
          : Number(actual) < Number(expected);
    return { [pass ? "yes" : "no"]: item };
  },
  merge: ({ inputs }) => ({
    out: Object.fromEntries(
      inputs.flatMap(({ value }) =>
        object(value) ? Object.entries(value) : [],
      ),
    ),
  }),
  output: (ctx) => ({ out: data(ctx) }),
};
