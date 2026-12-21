import type { Json, JsonObject } from "@workflow/types";
import {
  collection,
  ItemError,
  maxCollectionBytes,
  maxItems,
} from "./collection";
import type { ItemCollection, WorkflowItem } from "./types";

export type FlattenOptions = { depth: number } & (
  | { mode: "array"; select: (json: Json, index: number) => Json | undefined }
  | { mode: "object"; separator: string }
);
function isRecord(value: Json): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function flattenItems(input: ItemCollection, options: FlattenOptions) {
  const { depth } = options;
  if (!Number.isInteger(depth) || depth < 1 || depth > 12)
    throw new ItemError("Choose a depth from 1 to 12.");
  const output: WorkflowItem[] = [];
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const { json, index } of input.items) {
    if (options.mode === "array") {
      const array = options.select(json, index);
      if (!Array.isArray(array))
        throw new ItemError(`Expected an array at item ${index}.`);
      function emit(values: Json[], levels: number) {
        for (const value of values) {
          if (levels > 1 && Array.isArray(value)) emit(value, levels - 1);
          else {
            if (output.length >= maxItems)
              throw new ItemError(`Flatten exceeds ${maxItems} items.`);
            output.push({ index: output.length, json: value });
          }
        }
      }
      emit(array, depth);
    } else {
      if (!isRecord(json))
        throw new ItemError(`Expected an object at item ${index}.`);
      const { separator } = options;
      const fields = new Map<string, Json>();
      function visit(record: JsonObject, prefix: string, levels: number) {
        for (const [key, value] of Object.entries(record)) {
          const path = prefix + key;
          if (levels > 0 && isRecord(value) && Object.keys(value).length)
            visit(value, path + separator, levels - 1);
          else {
            if (fields.has(path))
              throw new ItemError(`Flattened fields collide at item ${index}.`);
            // Long parent names can expand into many repeated prefixes.
            bytes += encoder.encode(path).length;
            if (bytes > maxCollectionBytes)
              throw new ItemError("Collection exceeds 256 KiB.");
            fields.set(path, value);
          }
        }
      }
      visit(json, "", depth);
      output.push({ index, json: Object.fromEntries(fields) });
    }
  }
  return collection(output);
}
