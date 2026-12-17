import type { NodeDefinition } from "../core/node-definition";
import { parse, validateTriggerInput } from "../core/validation";
export const manualDefinition = {
  type: "manual",
  category: "triggers",
  properties: [{ key: "json", label: "Input JSON", multiline: true }],
  version: 1,
  ports: ["out"],
  name: "Manual trigger",
  color: "#7651df",
  defaults: { json: '{\n  "total": 240\n}' },
  hint: "Start a run with a JSON object.",
  validate(config) {
    validateTriggerInput(parse(config.json));
  },
} satisfies NodeDefinition;
