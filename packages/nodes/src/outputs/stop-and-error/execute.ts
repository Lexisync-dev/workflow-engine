import type { NodeExecutor } from "@workflow/engine";
import { WorkflowStop } from "@workflow/errors";
export const execute: NodeExecutor = ({ config }) => {
  throw new WorkflowStop(String(config.code), String(config.message));
};
