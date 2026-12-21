import type { Json } from "@workflow/types";
import { collection, ItemError, maxItems } from "./collection";
import type { ItemCollection } from "./types";
/** The index always refers to the original array, including duplicate values. */
export function splitOut(value: Json | undefined): ItemCollection {
  if (value === undefined) throw new ItemError("The array field is missing.");
  if (!Array.isArray(value)) throw new ItemError("Select an array to split.");
  if (value.length > maxItems)
    throw new ItemError(`Split Out accepts at most ${maxItems} items.`);
  const items = value.map((json, index) => ({ index, json }));
  return collection(items);
}
