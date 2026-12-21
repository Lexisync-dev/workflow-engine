import { collection } from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";
export function filterItems(
  input: ItemCollection,
  predicate: (item: WorkflowItem) => boolean,
): ItemCollection {
  return collection(input.items.filter(predicate));
}
