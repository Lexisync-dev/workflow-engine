import { type GroupOptions, maxItems } from "@workflow/items";
import type { NodeDefinition } from "../core/node-definition";
import { invalid, object, parse } from "../core/validation";
import { integer, outputName, selectField } from "./transform-fields";

export function groupKeys(raw: unknown) {
  if (typeof raw !== "string" || raw.length > 32000)
    invalid("Invalid group fields.");
  const list = parse(raw);
  if (!Array.isArray(list) || !list.length || list.length > 8)
    invalid("Choose 1–8 grouping fields.");
  const ids = new Set<string>();
  return list.map((key) => {
    if (
      !object(key) ||
      Object.keys(key).length !== 3 ||
      typeof key.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(key.id) ||
      ids.has(key.id) ||
      typeof key.field !== "string" ||
      typeof key.name !== "string" ||
      key.field.length > 512 ||
      key.name.length > 64
    )
      invalid("Invalid grouping field.");
    ids.add(key.id);
    return { id: key.id, field: key.field, name: key.name };
  });
}
export function groupOptions(config: Record<string, unknown>): GroupOptions {
  const { missing } = config;
  if (missing !== "skip" && missing !== "error" && missing !== "null")
    invalid("Choose how to handle missing fields.");
  const itemsField = outputName(config.itemsField);
  const names = new Set([itemsField]);
  const keys = groupKeys(config.keys).map(({ name, field }) => {
    outputName(name);
    if (names.has(name)) invalid("Use a distinct name for every output field.");
    names.add(name);
    return { name, select: selectField(field) };
  });
  return {
    keys,
    missing,
    itemsField,
    maxSize: integer(config.maxSize, 1, maxItems),
  };
}
export const groupByDefinition = {
  type: "groupBy",
  name: "Group By",
  category: "transformations",
  version: 1,
  color: "#8f569e",
  ports: ["out"],
  defaults: {
    keys: JSON.stringify([
      { id: "first", field: "customer", name: "customer" },
    ]),
    itemsField: "items",
    missing: "error",
    maxSize: "1000",
  },
  properties: [
    { key: "keys", label: "Group fields" },
    { key: "itemsField", label: "Grouped rows field" },
    {
      key: "missing",
      label: "Missing fields",
      options: { error: "Fail", skip: "Skip row", null: "Group with null" },
    },
    { key: "maxSize", label: "Maximum rows per group" },
  ],
  hint: "Keep the original rows together for each unique combination of fields. Groups follow first appearance.",
  validate(config) {
    groupOptions(config);
  },
} satisfies NodeDefinition;
