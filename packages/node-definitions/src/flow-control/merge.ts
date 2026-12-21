import type { NodeDefinition } from "../core/node-definition";
export const mergeDefinition = {
  type: "merge",
  category: "flow-control",
  properties: [],
  version: 1,
  inputs: [{ id: "in", label: "Input", multiple: true }],
  ports: ["out"],
  name: "Merge",
  color: "#b13e89",
  defaults: {},
  hint: "Combine active inputs. Later values replace earlier fields with the same name.",
  validate() {},
} satisfies NodeDefinition;
