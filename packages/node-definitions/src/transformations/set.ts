import type { NodeDefinition } from "../core/node-definition";
import { field, value } from "../core/node-property";
import { checkJson, parse, validateField } from "../core/validation";
export const setDefinition = {
  type: "set",
  category: "transformations",
  properties: [field, value],
  version: 1,
  ports: ["out"],
  name: "Set field",
  color: "#167cc2",
  defaults: { field: "queue", value: "priority" },
  hint: "Add or replace a field. Values can be plain text or JSON.",
  validate(config) {
    validateField(config);
    checkJson(parse(config.value));
  },
} satisfies NodeDefinition;
