export class ExpressionError extends Error {
  readonly name = "ExpressionError";
}

export const functions = {
  upper: "Uppercase text",
  lower: "Lowercase text",
  trim: "Trim surrounding whitespace",
  length: "Count characters or array items",
} as const;
type Reference = {
  transform?: keyof typeof functions;
  root: "json" | "execution" | "node";
  nodeId?: string;
  path: (string | number)[];
};
export type Segment = string | Reference;
const forbidden = new Set(["constructor", "__proto__", "prototype"]);

function parseReference(source: string): Reference {
  const call = /^(upper|lower|trim|length)\(([\s\S]*)\)$/.exec(source.trim());
  if (call)
    return {
      ...parsePath(call[2]),
      transform: call[1] as keyof typeof functions,
    };
  return parsePath(source);
}
function parsePath(source: string): Reference {
  let rest = source.trim();
  let reference: Reference;
  const node = /^\$node\[(["'])([a-zA-Z0-9_-]{1,64})\1\]\.json/.exec(rest);
  if (node) {
    reference = { root: "node", nodeId: node[2], path: [] };
    rest = rest.slice(node[0].length);
  } else if (rest.startsWith("$json")) {
    reference = { root: "json", path: [] };
    rest = rest.slice("$json".length);
  } else if (rest === "$execution.id") {
    return { root: "execution", path: ["id"] };
  } else {
    throw new ExpressionError(
      "Start with $json, $execution.id or $node['id'].json.",
    );
  }

  while (rest) {
    const token =
      /^(?:\.([a-zA-Z_$][\w$]*)|\[(0|[1-9]\d{0,8})\]|\['([^'\\\r\n]+)'\]|\["([^"\\\r\n]+)"\])/.exec(
        rest,
      );
    if (!token)
      throw new ExpressionError("Use a field, quoted key or array index.");
    const key = token[1] ?? token[3] ?? token[4] ?? Number(token[2]);
    if (typeof key === "string" && forbidden.has(key))
      throw new ExpressionError("Reserved property name.");
    if (reference.path.length >= 32)
      throw new ExpressionError("Path exceeds 32 steps.");
    reference.path.push(key);
    rest = rest.slice(token[0].length);
  }
  return reference;
}

// Quotes only have meaning inside a reference. Escaped keys remain invalid
// under parseReference's path grammar.
function closingDelimiter(source: string, from: number) {
  let quote = "";
  for (let i = from; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === "'" || char === '"') quote = char;
    else if (source.startsWith("}}", i)) return i;
  }
  return -1;
}

export function parseExpression(source: string): Segment[] {
  if (source.length > 4096)
    throw new ExpressionError("Use at most 4096 characters.");
  const segments: Segment[] = [];
  let cursor = 0;
  let count = 0;
  while (cursor < source.length) {
    const start = source.indexOf("{{", cursor);
    const stray = source.indexOf("}}", cursor);
    if (stray !== -1 && (start === -1 || stray < start))
      throw new ExpressionError("Unexpected closing braces.");
    if (start === -1) {
      segments.push(source.slice(cursor));
      break;
    }
    const end = closingDelimiter(source, start + 2);
    if (end < 0) throw new ExpressionError("Close the expression with }}.");
    if (++count > 32) throw new ExpressionError("Use at most 32 references.");
    if (start > cursor) segments.push(source.slice(cursor, start));
    segments.push(parseReference(source.slice(start + 2, end)));
    cursor = end + 2;
  }
  if (!count) throw new ExpressionError("Wrap a reference in {{ and }}.");
  return segments;
}

export function validateExpression(
  source: string,
  ancestors?: readonly string[],
) {
  for (const segment of parseExpression(source)) {
    if (
      typeof segment !== "string" &&
      segment.nodeId &&
      ancestors &&
      !ancestors.includes(segment.nodeId)
    )
      throw new ExpressionError("Reference a connected upstream node.");
  }
}

// Find the reference containing the caret, respecting delimiters inside quoted keys.
export function editingReference(source: string, caret: number) {
  if (source.length > 4096 || caret < 0 || caret > source.length) return;
  let cursor = 0;
  for (let count = 0; count < 32; count++) {
    const start = source.indexOf("{{", cursor);
    if (start === -1 || start + 2 > caret) return;
    const end = closingDelimiter(source, start + 2);
    if (end < 0 || caret <= end)
      return {
        start,
        end: end < 0 ? source.length : end + 2,
        prefix: source.slice(start + 2, caret).trimStart(),
        closed: end >= 0,
      };
    cursor = end + 2;
  }
}
