import type { Json } from "@workflow/types";

export type WorkflowItem = { index: number; json: Json };
export type ItemCollection = { count: number; items: WorkflowItem[] };
export const maxItems = 1000;
export const maxCollectionBytes = 256 * 1024;

export class ItemError extends Error {}

/** The index always refers to the original array, including duplicate values. */
export function splitOut(value: Json | undefined): ItemCollection {
  if (value === undefined) throw new ItemError("The array field is missing.");
  if (!Array.isArray(value)) throw new ItemError("Select an array to split.");
  if (value.length > maxItems)
    throw new ItemError(`Split Out accepts at most ${maxItems} items.`);
  const items = value.map((json, index) => ({ index, json }));
  return collection(items);
}

function collection(items: WorkflowItem[]): ItemCollection {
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
    throw new ItemError("Connect a Split Out or Filter collection.");
  let previous = -1;
  const items = input.items.map((item) => {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.index !== "number" ||
      !Number.isInteger(item.index) ||
      item.index <= previous ||
      item.index >= maxItems ||
      !Object.hasOwn(item, "json")
    )
      throw new ItemError(
        "Expected ordered items with original indexes and JSON values.",
      );
    previous = item.index;
    return { index: item.index, json: item.json };
  });
  return collection(items);
}

export function filterItems(
  input: ItemCollection,
  predicate: (item: WorkflowItem) => boolean,
): ItemCollection {
  return collection(input.items.filter(predicate));
}
