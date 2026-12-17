import type { Json, PlaygroundKind, PlaygroundNode } from "@workflow/types";

interface Definition {
  version: number;
  ports: string[];
  name: string;
  color: string;
  defaults: Record<string, string>;
  hint: string;
}
export const definitions = {
  manual: {
    version: 1,
    ports: ["out"],
    name: "Manual trigger",
    color: "#7651df",
    defaults: { json: '{\n  "total": 240\n}' },
    hint: "Start a run with a JSON object.",
  },
  set: {
    version: 1,
    ports: ["out"],
    name: "Set field",
    color: "#167cc2",
    defaults: { field: "queue", value: "priority" },
    hint: "Add or replace a field. Values can be plain text or JSON.",
  },
  math: {
    version: 1,
    ports: ["out"],
    name: "Math",
    color: "#c36712",
    defaults: { field: "total", operator: "multiply", value: "2" },
    hint: "Update a numeric field in the incoming object.",
  },
  condition: {
    version: 1,
    ports: ["yes", "no"],
    name: "Condition",
    color: "#118269",
    defaults: { field: "total", operator: "gte", value: "150" },
    hint: "Route data to Yes or No. Use numbers for range comparisons.",
  },
  merge: {
    version: 1,
    ports: ["out"],
    name: "Merge",
    color: "#b13e89",
    defaults: {},
    hint: "Combine active inputs. Later values replace earlier fields with the same name.",
  },
  output: {
    version: 1,
    ports: [],
    name: "Output",
    color: "#46546d",
    defaults: {},
    hint: "Inspect the final object for this branch.",
  },
} satisfies Record<PlaygroundKind, Definition>;
export const ports = (kind: PlaygroundKind): readonly string[] =>
  definitions[kind].ports;
export class ValidationError extends Error {}
function invalid(message: string): never {
  throw new ValidationError(message);
}
export function object(value: unknown): value is Record<string, Json> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function parse(text: string): Json {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
export function checkJson(value: Json, depth = 0) {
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

export function validateNode(
  { id, kind, config }: PlaygroundNode,
  draft: boolean,
) {
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
    typeof kind !== "string" ||
    !Object.hasOwn(definitions, kind)
  )
    invalid("Invalid node ID or unsupported node type.");
  if (
    !object(config) ||
    Object.keys(config).length !==
      Object.keys(definitions[kind].defaults).length ||
    Object.keys(definitions[kind].defaults).some(
      (k) => typeof config[k] !== "string",
    )
  )
    invalid(`Invalid settings for ${kind}.`);
  checkJson(config);
  if (draft) return;
  if (kind === "manual") {
    validateTriggerInput(parse(config.json));
  }
  if (
    Object.keys(definitions[kind].defaults).includes("field") &&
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
