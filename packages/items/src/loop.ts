import type { Json } from "@workflow/types";
import {
  collection,
  ItemError,
  maxCollectionBytes,
  maxItems,
} from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export type LoopOptions = {
  batchSize: number;
  apply: (item: WorkflowItem, batch: number) => Json;
};
export type LoopBatch = { batch: number; items: WorkflowItem[] };

// Advance only after the caller has durably saved the yielded batch.
// The browser drains the same iterator without a journal.
export function* loopBatches(
  input: ItemCollection,
  { batchSize, apply }: LoopOptions,
  saved: readonly LoopBatch[] = [],
): Generator<LoopBatch, ItemCollection> {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > maxItems)
    throw new ItemError("Invalid batch size.");
  if (saved.length > Math.ceil(input.count / batchSize))
    throw new ItemError("Unexpected saved batch.");
  const output: WorkflowItem[] = [];
  const encoder = new TextEncoder();
  let bytes = JSON.stringify({ count: input.count, items: [] }).length;
  for (
    let offset = 0, batch = 1;
    offset < input.count;
    offset += batchSize, batch++
  ) {
    const rows = input.items.slice(offset, offset + batchSize);
    const prior = saved[batch - 1];
    if (prior && (prior.batch !== batch || prior.items.length !== rows.length))
      throw new ItemError("Invalid saved batch.");
    const items = rows.map((row, i) => {
      const item = prior
        ? prior.items[i]
        : { index: row.index, json: apply(row, batch) };
      if (item.index !== row.index)
        throw new ItemError("Saved item index does not match input.");
      bytes +=
        encoder.encode(JSON.stringify(item)).length + (output.length ? 1 : 0);
      if (bytes > maxCollectionBytes)
        throw new ItemError("Collection exceeds 256 KiB.");
      output.push(item);
      return item;
    });
    if (!prior) yield { batch, items };
  }
  return collection(output);
}

export function loopItems(input: ItemCollection, options: LoopOptions) {
  const batches = loopBatches(input, options);
  let result = batches.next();
  while (!result.done) result = batches.next();
  return result.value;
}
