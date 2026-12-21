import { ItemError, maxCollectionBytes, maxItems } from "@workflow/items";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
import { fieldTransform, integer, scopeProperty } from "./transform-fields";

const operations = {
  trim: "Trim whitespace",
  upper: "Uppercase",
  lower: "Lowercase",
  replace: "Replace all",
  split: "Split",
  slice: "Extract range",
  length: "Length",
};
export function textTransform(config: Record<string, unknown>) {
  const { operation, find, replacement } = config;
  if (typeof operation !== "string" || !Object.hasOwn(operations, operation))
    invalid("Choose a text operation.");
  if (
    typeof find !== "string" ||
    typeof replacement !== "string" ||
    find.length > 512 ||
    replacement.length > 512
  )
    invalid("Use text up to 512 characters.");
  if ((operation === "replace" || operation === "split") && !find)
    invalid("Enter a nonempty search value.");
  const start =
    operation === "slice"
      ? integer(config.start, -maxCollectionBytes, maxCollectionBytes)
      : 0;
  const end =
    operation === "slice" && config.end !== ""
      ? integer(config.end, -maxCollectionBytes, maxCollectionBytes)
      : undefined;
  return fieldTransform(config, (value, index) => {
    if (typeof value !== "string")
      throw new ItemError(`Expected text at item ${index}.`);
    switch (operation) {
      case "trim":
        return value.trim();
      case "upper":
        return value.toUpperCase();
      case "lower":
        return value.toLowerCase();
      case "length":
        return Array.from(value).length;
      case "slice":
        return Array.from(value).slice(start, end).join("");
      case "split": {
        const parts = value.split(find, maxItems + 1);
        if (parts.length > maxItems)
          throw new ItemError(`Split exceeds ${maxItems} parts.`);
        return parts;
      }
      case "replace": {
        // Check expansion before allocating a potentially very large replacement.
        const growth = replacement.length - find.length;
        if (growth > 0) {
          let size = value.length;
          for (
            let i = value.indexOf(find);
            i >= 0;
            i = value.indexOf(find, i + find.length)
          ) {
            size += growth;
            if (size > maxCollectionBytes)
              throw new ItemError("Result exceeds 256 KiB.");
          }
        }
        return value.replaceAll(find, () => replacement);
      }
      default:
        return invalid("Choose a text operation.");
    }
  });
}
export const textDefinition = {
  type: "text",
  name: "Text",
  category: "transformations",
  version: 1,
  color: "#4667b1",
  ports: ["out"],
  defaults: {
    scope: "collection",
    operation: "trim",
    field: "text",
    output: "text",
    find: ",",
    replacement: "",
    start: "0",
    end: "",
  },
  properties: [
    scopeProperty,
    { key: "operation", label: "Operation", options: operations },
    { key: "field", label: "Text field" },
    { key: "find", label: "Search text or delimiter" },
    { key: "replacement", label: "Replacement" },
    { key: "start", label: "Start index" },
    { key: "end", label: "End index (exclusive)" },
    { key: "output", label: "Output field" },
  ],
  hint: "Write to a top-level field. Existing values at that field are replaced. Search and replacement use literal text.",
  validate(config) {
    textTransform(config);
  },
} satisfies NodeDefinition;
