import type { DuplicateOptions } from "@workflow/items";
import { itemField } from "../core/item-field";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

export const maxDuplicateFields = 8;
export function duplicateOptions({
  compare,
  keep,
  fields,
}: Record<string, unknown>): DuplicateOptions {
  if (keep !== "first" && keep !== "last")
    invalid("Choose the first or last occurrence.");
  if (typeof fields !== "string" || fields.length > 8192)
    invalid("Invalid comparison fields.");
  if (compare === "whole") return { keep, fields: [] };
  if (compare !== "fields") invalid("Choose how to compare items.");
  const paths = fields
    .split(/\r?\n/)
    .map((path) => path.trim())
    .filter(Boolean);
  if (
    !paths.length ||
    paths.length > maxDuplicateFields ||
    new Set(paths).size !== paths.length
  )
    invalid(`Enter 1–${maxDuplicateFields} distinct fields, one per line.`);
  return { keep, fields: paths.map(itemField) };
}

export const removeDuplicatesDefinition: NodeDefinition & {
  type: "removeDuplicates";
} = {
  type: "removeDuplicates",
  name: "Remove Duplicates",
  version: 1,
  category: "transformations",
  color: "#197981",
  defaults: { compare: "whole", fields: "", keep: "first" },
  ports: ["out"],
  properties: [
    {
      key: "compare",
      label: "Compare",
      options: { whole: "Entire item", fields: "Selected fields" },
    },
    {
      key: "keep",
      label: "Keep",
      options: { first: "First occurrence", last: "Last occurrence" },
    },
    {
      key: "fields",
      collection: "duplicates",
      label: "Comparison fields",
      multiline: true,
    },
  ],
  hint: "Compare within this collection. All selected fields must match. Missing fields keep the item. Null values match other nulls.",
  validate(config) {
    duplicateOptions(config);
  },
};
