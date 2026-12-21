import type { Json } from "@workflow/types";
import type { ItemCollection, WorkflowItem } from "./types";
export const maxItems = 1000;
export const maxCollectionBytes = 256 * 1024;

export class ItemError extends Error {}

export function collection(items: WorkflowItem[]): ItemCollection {
  const result = { count: items.length, items };
  if (
    new TextEncoder().encode(JSON.stringify(result)).length > maxCollectionBytes
  )
    throw new ItemError("Collection exceeds 256 KiB.");
  return result;
}

/** Validate the envelope even when supplied by a trigger or another node. */
export function readCollection(input: Json): ItemCollection {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    !Array.isArray(input.items) ||
    input.count !== input.items.length ||
    input.items.length > maxItems
  )
    throw new ItemError(
      "Connect a collection from Split Out or another collection node.",
    );
  const seen = new Set<number>();
  const items = input.items.map((item) => {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.index !== "number" ||
      !Number.isInteger(item.index) ||
      item.index < 0 ||
      seen.has(item.index) ||
      item.index >= maxItems ||
      !Object.hasOwn(item, "json")
    )
      throw new ItemError(
        "Expected items with unique source indexes and JSON values.",
      );
    seen.add(item.index);
    return { index: item.index, json: item.json };
  });
  return collection(items);
}
