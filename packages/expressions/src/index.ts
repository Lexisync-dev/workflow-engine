import type { Json } from "@workflow/types";
import {
  ExpressionError,
  editingReference,
  parseExpression,
  type Segment,
  validateExpression,
} from "./parser";

export {
  ExpressionError,
  editingReference,
  functions,
  validateExpression,
} from "./parser";
export interface ExpressionContext {
  json: Json;
  execution: { id: string };
  node?: (id: string) => Json | undefined;
}

function resolve(
  reference: Exclude<Segment, string>,
  context: ExpressionContext,
): Json {
  const result = readReference(reference, context);
  switch (reference.transform) {
    case "length":
      if (typeof result === "string") return Array.from(result).length;
      if (Array.isArray(result)) return result.length;
      throw new ExpressionError("length expects text or an array.");
    case "upper":
    case "lower":
    case "trim":
      if (typeof result !== "string")
        throw new ExpressionError("This function expects text.");
      return reference.transform === "upper"
        ? result.toUpperCase()
        : reference.transform === "lower"
          ? result.toLowerCase()
          : result.trim();
    default:
      return result;
  }
}
function readReference(
  reference: Exclude<Segment, string>,
  context: ExpressionContext,
): Json {
  if (reference.root === "execution") return context.execution.id;
  const value = reference.nodeId
    ? context.node?.(reference.nodeId)
    : context.json;
  if (value === undefined)
    throw new ExpressionError("Upstream output is unavailable.");
  return readPath(value, reference.path);
}

function readPath(value: Json, path: (string | number)[]): Json {
  for (const key of path) {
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

export interface FieldCompletion {
  key: string;
  type: string;
  insert: string;
  start: number;
  end: number;
  close: boolean;
}

function fieldToken(key: string, array: boolean) {
  if (array) return /^(0|[1-9]\d{0,8})$/.test(key) ? `[${key}]` : undefined;
  if (/^[a-zA-Z_$][\w$]*$/.test(key)) return `.${key}`;
  if (!key || /[\\\r\n]/.test(key)) return;
  if (!key.includes('"')) return `["${key}"]`;
  if (!key.includes("'")) return `['${key}']`;
}

// Resolve only the completed parent path. Never enumerate inherited properties,
// invoke getters or return payload values in completion items.
export function completeFields(
  source: string,
  caret: number,
  context: ExpressionContext,
  ancestors: readonly string[],
): FieldCompletion[] {
  const active = editingReference(source, caret);
  if (!active) return [];
  const { prefix, closed } = active;
  const partial =
    /(?:\.([\w$]*)|\[(\d*)|\["([^"\\\r\n]*)|\['([^'\\\r\n]*))$/.exec(prefix);
  // The .json in a node reference belongs to the root.
  const token = /^\$node\[(["'])[\w-]+\1\]\.json$/.test(prefix)
    ? undefined
    : partial;
  const start = caret - (token?.[0].length ?? 0);
  const parent = token ? prefix.slice(0, token.index) : prefix;
  const filter = (
    token?.slice(1).find((v) => v !== undefined) ?? ""
  ).toLowerCase();
  const tail = source.slice(caret);
  let suffix = "";
  if (token?.[1] !== undefined) suffix = /^[\w$]*/.exec(tail)?.[0] ?? "";
  else if (token?.[2] !== undefined) suffix = /^\d*\]?/.exec(tail)?.[0] ?? "";
  else if (token?.[3] !== undefined)
    suffix = /^[^"\\\r\n]*"\]/.exec(tail)?.[0] ?? "";
  else if (token?.[4] !== undefined)
    suffix = /^[^'\\\r\n]*'\]/.exec(tail)?.[0] ?? "";
  // An incomplete quoted key must never consume a neighboring reference.
  if (suffix.includes("}}") && suffix.includes("{{")) return [];
  const end = caret + suffix.length;
  if (!parent || /\s$/.test(parent)) return [];
  const result: FieldCompletion[] = [];
  const close = !closed && end === source.length;
  for (const field of expressionFields(parent, context, ancestors, filter)) {
    if (
      source.length - (end - start) + field.insert.length + (close ? 3 : 0) >
      4096
    )
      continue;
    result.push({ ...field, start, end, close });
    if (result.length === 40) break;
  }
  return result;
}

// Iterate lazily so the field mapper can page large outputs without exposing values.
export function* expressionFields(
  parent: string,
  context: ExpressionContext,
  ancestors: readonly string[],
  filter = "",
): Generator<Pick<FieldCompletion, "key" | "type" | "insert">> {
  try {
    const parts = parseExpression(`{{${parent}}}`);
    const ref = parts[0];
    if (
      parts.length !== 1 ||
      typeof ref === "string" ||
      ref.root === "execution" ||
      ref.path.length >= 32 ||
      (ref.nodeId && !ancestors.includes(ref.nodeId))
    )
      return;
    const target = resolve(ref, context);
    if (target === null || typeof target !== "object") return;
    for (const key of Object.keys(target)) {
      if (!key.toLowerCase().startsWith(filter)) continue;
      const insert = fieldToken(key, Array.isArray(target));
      if (!insert) continue;
      const descriptor = Object.getOwnPropertyDescriptor(target, key);
      if (!descriptor || !("value" in descriptor)) continue;
      try {
        validateExpression(`{{${parent}${insert}}}`, ancestors);
      } catch (error) {
        if (!(error instanceof ExpressionError)) throw error;
        continue;
      }
      const value = descriptor.value;
      const type =
        value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
      yield { key, type, insert };
    }
  } catch (error) {
    if (error instanceof ExpressionError) return;
    throw error;
  }
}

// Only collection predicates may use these roots. Reuse the existing path
// grammar without enabling item references in ordinary node expressions.
export function compileItemReference(
  source: string,
): (json: Json, index: number) => Json | undefined {
  const text = source.trim();
  if (text.length > 512 || !text.startsWith("{{") || !text.endsWith("}}"))
    throw new ExpressionError("Use one item reference.");
  const body = text.slice(2, -2).trim();
  if (body === "$index") return (_, index) => index;
  if (!body.startsWith("$item"))
    throw new ExpressionError("Use $item or $index.");
  const segments = parseExpression(`{{ $json${body.slice(5)} }}`);
  const ref = segments[0];
  if (segments.length !== 1 || typeof ref === "string" || ref.root !== "json")
    throw new ExpressionError("Use one item reference.");
  return (json) => {
    try {
      return readPath(json, ref.path);
    } catch (error) {
      if (error instanceof ExpressionError) return undefined;
      throw error;
    }
  };
}
