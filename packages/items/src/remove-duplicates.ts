import type { Json } from "@workflow/types";
import { collection, ItemError } from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export type DuplicateOptions = {
  keep: "first" | "last";
  fields: readonly ((json: Json, index: number) => Json | undefined)[];
};

// Object property order may change across JSONB round trips. Array order matters.
function canonical(value: Json): Json {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonical(value[key])]),
  );
}

export function removeDuplicates(
  input: ItemCollection,
  { fields, keep }: DuplicateOptions,
) {
  if (keep !== "first" && keep !== "last")
    throw new ItemError("Choose first or last occurrence.");
  const seen = new Set<string>();
  const retained: WorkflowItem[] = [];
  const missing: number[] = [];
  // Scan from the chosen end, then restore the order of the retained occurrences.
  const rows = keep === "last" ? [...input.items].reverse() : input.items;
  for (const item of rows) {
    const values = fields.length
      ? fields.map((select) => select(item.json, item.index))
      : [item.json];
    if (!values.every((value): value is Json => value !== undefined)) {
      missing.push(item.index);
    } else {
      const key = JSON.stringify(values.map(canonical));
      if (seen.has(key)) continue;
      seen.add(key);
    }
    retained.push(item);
  }
  if (keep === "last") {
    retained.reverse();
    missing.reverse();
  }
  return { out: collection(retained), missing };
}
