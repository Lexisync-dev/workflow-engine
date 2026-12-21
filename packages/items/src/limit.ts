import { collection, ItemError, maxItems } from "./collection";
import type { ItemCollection } from "./types";

export type LimitOptions = { position: "first" | "last"; count: number };

export function limitItems(
  input: ItemCollection,
  { position, count }: LimitOptions,
): ItemCollection {
  if (position !== "first" && position !== "last")
    throw new ItemError("Choose first or last items.");
  if (!Number.isInteger(count) || count < 0 || count > maxItems)
    throw new ItemError(`Use an item limit from 0 to ${maxItems}.`);
  // A positive start also handles zero, where slice(-0) would keep everything.
  const start =
    position === "last" ? Math.max(0, input.items.length - count) : 0;
  return collection(input.items.slice(start, start + count));
}
