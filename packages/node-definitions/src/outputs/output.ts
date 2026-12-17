import type { NodeDefinition } from "../core/node-definition";
export const outputDefinition = {
  type: "output",
  category: "outputs",
  properties: [],
  version: 1,
  ports: [],
  name: "Output",
  color: "#46546d",
  defaults: {},
  hint: "Inspect the final object for this branch.",
  validate() {},
} satisfies NodeDefinition;
