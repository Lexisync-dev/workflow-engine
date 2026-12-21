import { WorkflowStop } from "@workflow/errors";
import type { NodeDefinition } from "../core/node-definition";
import { invalid } from "../core/validation";
export const stopAndErrorDefinition: NodeDefinition = {
  type: "stopAndError",
  category: "outputs",
  version: 1,
  ports: [],
  name: "Stop and Error",
  color: "#B83D47",
  defaults: {
    code: "WORKFLOW_STOPPED",
    message: "Workflow stopped by a rule.",
  },
  properties: [
    { key: "code", label: "Error code" },
    { key: "message", label: "Error message", multiline: true },
  ],
  hint: "End the run as failed. The code and message are visible in history. Keep secrets out of both.",
  validate({ code, message }) {
    try {
      new WorkflowStop(code, message);
    } catch {
      invalid(
        "Use an uppercase code (1–48 letters, digits or underscores, starting with a letter) and a single-line message of 1–500 characters.",
      );
    }
  },
};
