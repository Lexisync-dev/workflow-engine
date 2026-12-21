import type { NodeDefinition } from "../core/node-definition";
import { field, value, valueMode } from "../core/node-property";
import {
  checkJson,
  invalid,
  isExpression,
  parse,
  validateField,
} from "../core/validation";

const options = { gte: "≥ At least", lt: "< Less than", equals: "= Equals" };
export const conditionDefinition = {
  type: "condition",
  category: "flow-control",
  properties: [
    field,
    { key: "operator", label: "Operation", options },
    valueMode,
    value,
  ],
  version: 1,
  ports: ["yes", "no"],
  resolvePorts: () => [
    { id: "yes", label: "Yes", color: "var(--success)" },
    { id: "no", label: "No", color: "var(--warning)" },
  ],
  name: "Condition",
  color: "#118269",
  defaults: {
    valueMode: "fixed",
    field: "total",
    operator: "gte",
    value: "150",
  },
  hint: "Route data to Yes or No. Use numbers for range comparisons.",
  validate(config) {
    validateField(config);
    if (!Object.hasOwn(options, config.operator))
      invalid("Choose a comparison.");
    if (isExpression(config)) return;
    const v = parse(config.value);
    checkJson(v);
    if (
      config.operator === "equals"
        ? typeof v === "object" && v !== null
        : typeof v !== "number"
    )
      invalid("Use a number for ranges or a simple value for equality.");
  },
} satisfies NodeDefinition;
