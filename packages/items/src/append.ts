import { collection, ItemError, maxItems } from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export type AppendOrder = "asc" | "desc";

// Wire order can change when drafts are persisted. IDs survive publication.
export function orderedSources<T extends { source: string }>(
  inputs: readonly T[],
  order: AppendOrder,
) {
  if (order !== "asc" && order !== "desc")
    throw new ItemError("Choose a branch order.");
  const direction = order === "asc" ? 1 : -1;
  return [...inputs].sort((a, b) =>
    a.source === b.source ? 0 : a.source < b.source ? -direction : direction,
  );
}

export function appendItems(inputs: readonly ItemCollection[]) {
  if (!inputs.length) throw new ItemError("Connect at least one collection.");
  const items: WorkflowItem[] = [];
  for (const input of inputs) {
    if (items.length + input.items.length > maxItems)
      throw new ItemError(
        `Append Collections accepts at most ${maxItems} items in total.`,
      );
    for (const { json } of input.items)
      items.push({ index: items.length, json });
  }
  return collection(items);
}
