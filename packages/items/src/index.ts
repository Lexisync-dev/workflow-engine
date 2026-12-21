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
  const result = { count: items.length, items };
  if (
    new TextEncoder().encode(JSON.stringify(result)).length > maxCollectionBytes
  )
    throw new ItemError("Split Out output exceeds 256 KiB.");
  return result;
}
