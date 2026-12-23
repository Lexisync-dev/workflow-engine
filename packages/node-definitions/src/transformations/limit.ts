import { type LimitOptions, maxItems } from "@workflow/items";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

export function limitOptions({
  position,
  count,
}: Record<string, unknown>): LimitOptions {
  if (position !== "first" && position !== "last")
    invalid("Choose first or last items.");
  if (
    typeof count !== "string" ||
    !/^\d+$/.test(count) ||
    Number(count) > maxItems
  )
    invalid(`Enter a whole number from 0 to ${maxItems}.`);
  return { position, count: Number(count) };
}

export const limitDefinition = {
  type: "limit",
  name: "Limit",
  version: 1,
  category: "transformations",
  color: "#8054ac",
  defaults: { position: "first", count: "1" },
  ports: ["out"],
  properties: [
    {
      key: "position",
      label: "Keep",
      options: { first: "First items", last: "Last items" },
    },
    { key: "count", control: "integer", label: "Maximum items" },
  ],
  hint: `Keep up to ${maxItems} items in their current order. Use Sort first to keep the highest or lowest values. Zero returns an empty collection.`,
  validate(config) {
    limitOptions(config);
  },
} satisfies NodeDefinition;
