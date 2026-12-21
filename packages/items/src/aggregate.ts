import type { Json, JsonObject, JsonPrimitive } from "@workflow/types";
import { collection, ItemError } from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export const aggregateOperations = {
  count: "Count items",
  sum: "Sum",
  average: "Average",
  min: "Minimum",
  max: "Maximum",
};
export type AggregateOperation = keyof typeof aggregateOperations;
type Select = (json: Json, index: number) => Json | undefined;
export type Metric = { name: string } & (
  | { operation: "count" }
  | { operation: Exclude<AggregateOperation, "count">; select: Select }
);
export type AggregateOptions = { groupBy?: Select; metrics: Metric[] };

function summarize(rows: WorkflowItem[], metric: Metric) {
  if (metric.operation === "count") return rows.length;
  let count = 0;
  let result = 0;
  for (const row of rows) {
    const value = metric.select(row.json, row.index);
    if (value == null) continue;
    if (typeof value !== "number" || !Number.isFinite(value))
      throw new ItemError(
        `Expected a number for ${metric.name} at item ${row.index}.`,
      );
    count++;
    switch (metric.operation) {
      case "sum":
        result += value;
        break;
      case "average":
        // Avoid an overflowing intermediate sum for large finite values.
        result =
          Math.sign(result) === Math.sign(value)
            ? result + (value - result) / count
            : result * ((count - 1) / count) + value / count;
        break;
      case "min":
        result = count === 1 ? value : Math.min(value, result);
        break;
      case "max":
        result = count === 1 ? value : Math.max(value, result);
        break;
    }
    if (!Number.isFinite(result))
      throw new ItemError(`Numeric overflow for ${metric.name}.`);
  }
  return count || metric.operation === "sum" ? result : null;
}

export function aggregateItems(
  input: ItemCollection,
  { groupBy, metrics }: AggregateOptions,
): ItemCollection {
  const groups = new Map<JsonPrimitive, WorkflowItem[]>();
  if (!groupBy) groups.set(null, input.items);
  else
    for (const row of input.items) {
      const key = groupBy(row.json, row.index);
      if (key === undefined || (key !== null && typeof key === "object"))
        throw new ItemError(
          `Expected a scalar group key at item ${row.index}.`,
        );
      const rows = groups.get(key);
      if (rows) rows.push(row);
      else groups.set(key, [row]);
    }
  // A summary represents several source rows, so it starts a new index sequence.
  const items = Array.from(groups, ([key, rows], index) => {
    const json: JsonObject = groupBy ? { group: key } : {};
    for (const metric of metrics) json[metric.name] = summarize(rows, metric);
    return { index, json };
  });
  return collection(items);
}
