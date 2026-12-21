import { instant } from "@workflow/conditions";
import type { Json } from "@workflow/types";
import { collection, ItemError } from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export const sortTypes = {
  number: "Number",
  string: "Text",
  boolean: "Boolean",
  date: "Date",
};
export type SortKey = {
  type: keyof typeof sortTypes;
  direction: "asc" | "desc";
  nulls: "first" | "last";
  select: (json: Json, index: number) => Json | undefined;
};

function keyValue(item: WorkflowItem, key: SortKey, priority: number) {
  const value = key.select(item.json, item.index);
  if (value == null) return null;
  switch (key.type) {
    case "number":
      if (typeof value === "number" && Number.isFinite(value)) return value;
      break;
    case "string":
      if (typeof value === "string") return value;
      break;
    case "boolean":
      if (typeof value === "boolean") return Number(value);
      break;
    case "date": {
      const time = instant(value);
      if (Number.isFinite(time)) return time;
      break;
    }
  }
  throw new ItemError(
    `Item ${item.index} needs a valid ${sortTypes[key.type].toLowerCase()} value for sort field ${priority + 1}.`,
  );
}

/** Resolve once per row, including singletons. Stable ties follow input order. */
export function sortItems(
  input: ItemCollection,
  keys: readonly SortKey[],
): ItemCollection {
  if (!keys.length) throw new ItemError("Choose a sort field.");
  const rows = input.items.map((item) => ({
    item,
    values: keys.map((key, i) => keyValue(item, key, i)),
  }));
  rows.sort((a, b) => {
    for (let i = 0; i < keys.length; i++) {
      const left = a.values[i],
        right = b.values[i];
      if (left === right) continue;
      const { direction, nulls } = keys[i];
      if (left === null) return nulls === "first" ? -1 : 1;
      if (right === null) return nulls === "first" ? 1 : -1;
      const order = left < right ? -1 : 1;
      return direction === "asc" ? order : -order;
    }
    return 0;
  });
  return collection(rows.map((row) => row.item));
}
