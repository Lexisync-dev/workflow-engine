import type { FlattenOptions } from "@workflow/items";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
import { integer, selectField } from "./transform-fields";

export function flattenOptions(
  config: Record<string, unknown>,
): FlattenOptions {
  const depth = integer(config.depth, 1, 12);
  const { mode, separator } = config;
  if (mode === "array")
    return { mode, depth, select: selectField(config.field) };
  if (mode !== "object") invalid("Choose arrays or objects.");
  if (
    typeof separator !== "string" ||
    !separator.length ||
    separator.length > 8
  )
    invalid("Enter a separator of 1–8 characters.");
  return { mode, depth, separator };
}
export const flattenDefinition = {
  type: "flatten",
  name: "Flatten",
  category: "transformations",
  version: 1,
  color: "#207c72",
  ports: ["out"],
  defaults: { mode: "array", field: "items", depth: "1", separator: "." },
  properties: [
    {
      key: "mode",
      label: "Flatten",
      options: {
        array: "Array field into rows",
        object: "Nested object fields",
      },
    },
    { key: "field", label: "Array field" },
    { key: "separator", label: "Field separator" },
    { key: "depth", label: "Depth" },
  ],
  hint: "Array mode emits only the selected elements. Object mode expands nested keys and keeps arrays intact.",
  validate(config) {
    flattenOptions(config);
  },
} satisfies NodeDefinition;
