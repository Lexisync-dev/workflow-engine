import type { NodeDefinition } from "../core/node-definition";
import { field, value } from "../core/node-property";
import { invalid, validateField } from "../core/validation";

const options = {
  multiply: "× Multiply",
  add: "+ Add",
  subtract: "− Subtract",
};
export const mathDefinition = {
  type: "math",
  category: "transformations",
  properties: [field, { key: "operator", label: "Operation", options }, value],
  version: 1,
  ports: ["out"],
  name: "Math",
  color: "#c36712",
  defaults: { field: "total", operator: "multiply", value: "2" },
  hint: "Update a numeric field in the incoming object.",
  validate(config) {
    validateField(config);
    if (
      !Object.hasOwn(options, config.operator) ||
      !config.value.trim() ||
      !Number.isFinite(Number(config.value))
    )
      invalid("Choose a math operation and a finite number.");
  },
} satisfies NodeDefinition;
