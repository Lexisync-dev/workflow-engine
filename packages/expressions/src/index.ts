import type { Json } from "@workflow/types";
import { ExpressionError, parseExpression, type Segment } from "./parser";

export { ExpressionError, validateExpression } from "./parser";

export interface ExpressionContext {
  json: Json;
  execution: { id: string };
  node?: (id: string) => Json | undefined;
}

function resolve(
  reference: Exclude<Segment, string>,
  context: ExpressionContext,
): Json {
  if (reference.root === "execution") return context.execution.id;
  let value = reference.nodeId
    ? context.node?.(reference.nodeId)
    : context.json;
  if (value === undefined)
    throw new ExpressionError("Upstream output is unavailable.");
  for (const key of reference.path) {
    if (
      value === null ||
      typeof value !== "object" ||
      Array.isArray(value) !== (typeof key === "number")
    )
      throw new ExpressionError("Path does not match the input type.");
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (!property || !("value" in property) || property.value === undefined)
      throw new ExpressionError("Missing input field or array item.");
    value = property.value as Json;
  }
  return value;
}

/** Standalone references preserve JSON types. Interpolated text accepts scalars only. */
export function evaluateExpression(
  source: string,
  context: ExpressionContext,
): Json {
  const parts = parseExpression(source);
  const first = parts[0];
  if (parts.length === 1 && typeof first !== "string")
    return resolve(first, context);
  let text = "";
  for (const part of parts) {
    const value = typeof part === "string" ? part : resolve(part, context);
    if (value !== null && typeof value === "object")
      throw new ExpressionError(
        "Use a single reference for objects and arrays.",
      );
    text += String(value);
    if (text.length > 65536)
      throw new ExpressionError("Interpolated text is too long.");
  }
  return text;
}

export function expressionSuggestions(
  nodes: readonly { id: string; label: string }[],
) {
  return [
    { label: "Current input", value: "{{ $json }}" },
    { label: "Execution ID", value: "{{ $execution.id }}" },
    ...nodes.map(({ id, label }) => ({
      label: label || id,
      value: `{{ $node['${id}'].json }}`,
    })),
  ];
}
