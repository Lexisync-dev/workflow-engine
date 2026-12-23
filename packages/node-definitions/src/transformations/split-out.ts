import type { NodeDefinition } from "../core/node-definition";
import { invalid, isExpression } from "../core/validation";

export const splitOutDefinition = {
  type: "splitOut",
  name: "Split Out",
  category: "transformations",
  version: 1,
  color: "#167c89",
  ports: ["out"],
  defaults: { valueMode: "fixed", value: "items" },
  properties: [
    {
      key: "valueMode",
      label: "Array source",
      options: { fixed: "Field name", expression: "Expression" },
    },
    {
      key: "value",
      expressionMode: "valueMode",
      label: "Array field or expression",
    },
  ],
  hint: "Choose a top-level array or use an expression for nested data. The next node receives one collection with count and items. Each item has index and json.",
  validate(config) {
    if (
      !isExpression(config) &&
      (!config.value.trim() || config.value.length > 80)
    )
      invalid("Enter an array field name of up to 80 characters.");
  },
} satisfies NodeDefinition;
