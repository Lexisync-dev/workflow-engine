import type { NodeDefinition } from "../core/node-definition";
import { field, value, valueMode } from "../core/node-property";
import {
  checkJson,
  isExpression,
  parse,
  validateField,
} from "../core/validation";
export const setDefinition = {
  type: "set",
  category: "transformations",
  properties: [field, valueMode, value],
  version: 1,
  ports: ["out"],
  name: "Set field",
  color: "#167cc2",
  defaults: { valueMode: "fixed", field: "queue", value: "priority" },
  hint: "Add or replace a field. Values can be plain text or JSON.",
  validate(config) {
    validateField(config);
    if (!isExpression(config)) checkJson(parse(config.value));
  },
} satisfies NodeDefinition;
