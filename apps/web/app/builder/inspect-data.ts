import { validateExpression } from "@workflow/expressions";
export function inspectFields(value: unknown, root = "$json") {
  const fields = new Map<string, string>();
  function visit(data: unknown, path: string) {
    if (data !== null && typeof data === "object") {
      const entries = Object.entries(data);
      if (entries.length) {
        for (const [key, item] of entries)
          visit(
            item,
            path +
              (Array.isArray(data) ? `[${key}]` : `[${JSON.stringify(key)}]`),
          );
        return;
      }
    }
    fields.set(path, JSON.stringify(data) ?? "undefined");
  }
  visit(value, root);
  return fields;
}
export function inspectRows(
  value: unknown,
  root: string,
  query: string,
  compare?: unknown,
) {
  const after = inspectFields(value, root),
    before = compare === undefined ? undefined : inspectFields(compare, root);
  const term = query.toLowerCase();
  return [...new Set([...after.keys(), ...(before?.keys() ?? [])])].flatMap(
    (path) => {
      const a = after.get(path),
        b = before?.get(path);
      if (before && a === b) return [];
      const text = before ? `${b ?? "∅"} → ${a ?? "∅"}` : a;
      return `${path} ${text}`.toLowerCase().includes(term)
        ? [{ path, text, raw: a }]
        : [];
    },
  );
}
export function fieldExpression(path: string) {
  const text = "{{ " + path + " }}";
  try {
    validateExpression(text, []);
    return text;
  } catch {
    return undefined;
  }
}
