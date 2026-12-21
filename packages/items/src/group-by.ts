import type { Json, JsonObject } from "@workflow/types";
import { collection, ItemError, maxItems } from "./collection";
import type { ItemCollection } from "./types";

export type GroupOptions = {
  keys: {
    name: string;
    select: (json: Json, index: number) => Json | undefined;
  }[];
  itemsField: string;
  missing: "error" | "skip" | "null";
  maxSize: number;
};

export function groupItems(input: ItemCollection, options: GroupOptions) {
  const { keys, itemsField, missing, maxSize } = options;
  if (
    !keys.length ||
    keys.length > 8 ||
    !Number.isInteger(maxSize) ||
    maxSize < 1 ||
    maxSize > maxItems
  )
    throw new ItemError("Invalid grouping limits.");
  const groups = new Map<string, { fields: JsonObject; rows: Json[] }>();
  for (const row of input.items) {
    const values = keys.map(({ select }) => select(row.json, row.index));
    if (values.includes(undefined)) {
      if (missing === "skip") continue;
      if (missing !== "null")
        throw new ItemError(`Missing group field at item ${row.index}.`);
    }
    if (values.some((v) => v !== null && typeof v === "object"))
      throw new ItemError(`Expected scalar group fields at item ${row.index}.`);
    // JSON tuples preserve types and escape delimiters within strings.
    const id = JSON.stringify(values);
    let group = groups.get(id);
    if (!group) {
      const fields = Object.fromEntries(
        keys.map(({ name }, i) => [name, values[i] ?? null]),
      );
      group = { fields, rows: [] };
      groups.set(id, group);
    }
    if (group.rows.length >= maxSize)
      throw new ItemError(
        `Group exceeds the limit of ${maxSize} ${maxSize === 1 ? "row" : "rows"}.`,
      );
    group.rows.push(row.json);
  }
  return collection(
    Array.from(groups.values(), ({ fields, rows }, index) => ({
      index,
      json: { ...fields, [itemsField]: rows },
    })),
  );
}
