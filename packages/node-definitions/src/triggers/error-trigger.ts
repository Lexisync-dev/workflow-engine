import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
export const errorTriggerDefinition: NodeDefinition = {
  type: "errorTrigger",
  category: "triggers",
  name: "Error Trigger",
  color: "#B33E5C",
  version: 1,
  ports: ["out"],
  properties: [{ key: "sourceWorkflowId", label: "Source workflow" }],
  defaults: { sourceWorkflowId: "" },
  hint: "Choose a source workflow, publish and activate. Only terminal failures start this workflow. Test uses a synthetic failure.",
  validate({ sourceWorkflowId }) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(sourceWorkflowId))
      invalid("Choose a source workflow.");
  },
};
