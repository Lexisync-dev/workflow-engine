import {
  type ItemCollection,
  ItemError,
  maxCollectionBytes,
  readCollection,
} from "@workflow/items";
import type { Json, JsonObject } from "@workflow/types";
import { itemField } from "../core/item-field";
import { checkJson, invalid, object } from "../core/validation";

export function outputName(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/.test(value) ||
    ["constructor", "prototype", "__proto__"].includes(value)
  )
    invalid("Use a safe output name with letters, numbers or underscores.");
  return value;
}
export function selectField(field: unknown) {
  if (typeof field !== "string" || field.length > 512)
    invalid("Enter a field path up to 512 characters.");
  return itemField(field);
}
export function integer(value: unknown, min: number, max: number) {
  if (
    typeof value !== "string" ||
    !/^-?\d+$/.test(value) ||
    Number(value) < min ||
    Number(value) > max
  )
    invalid(`Enter an integer from ${min} to ${max}.`);
  return Number(value);
}
export const scopeProperty = {
  key: "scope",
  label: "Apply to",
  options: { collection: "Each collection item", object: "One object" },
};
export function fieldTransform(
  { field, output, scope }: Record<string, unknown>,
  convert: (value: Json | undefined, index: number) => Json,
) {
  if (scope !== "collection" && scope !== "object")
    invalid("Choose a valid input type.");
  const select = selectField(field);
  const name = outputName(output);
  return (input: Json): JsonObject | ItemCollection => {
    const encoder = new TextEncoder();
    let bytes = 0;
    function apply(json: Json, index: number) {
      if (!object(json))
        throw new ItemError(`Expected an object at item ${index}.`);
      const value = convert(select(json, index), index);
      bytes += encoder.encode(JSON.stringify(value)).length;
      if (bytes > maxCollectionBytes)
        throw new ItemError("Result exceeds 256 KiB.");
      return { ...json, [name]: value };
    }
    if (scope === "object") {
      const out = apply(input, 0);
      checkJson(out);
      if (encoder.encode(JSON.stringify(out)).length > maxCollectionBytes)
        throw new ItemError("Result exceeds 256 KiB.");
      return out;
    }
    const rows = readCollection(input);
    const out = readCollection({
      count: rows.count,
      items: rows.items.map(({ index, json }) => ({
        index,
        json: apply(json, index),
      })),
    });
    checkJson(out);
    return out;
  };
}
