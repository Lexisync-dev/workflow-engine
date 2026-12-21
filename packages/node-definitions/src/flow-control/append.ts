import type { AppendOrder } from "@workflow/items";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";

export function appendOrder({ order }: Record<string, unknown>): AppendOrder {
  if (order !== "asc" && order !== "desc") invalid("Choose a branch order.");
  return order;
}

export const appendDefinition = {
  type: "append",
  name: "Append Collections",
  category: "flow-control",
  version: 1,
  color: "#287f84",
  defaults: { order: "asc" },
  inputs: [{ id: "in", label: "Input", multiple: true }],
  ports: ["out"],
  properties: [
    {
      key: "order",
      label: "Branch order",
      options: { asc: "Source ID ascending", desc: "Source ID descending" },
    },
  ],
  hint: "Combine active collections in the order shown. Each branch keeps its row order. Duplicates stay and indexes restart at zero.",
  validate(config) {
    appendOrder(config);
  },
} satisfies NodeDefinition;
