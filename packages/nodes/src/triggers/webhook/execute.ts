import type { NodeExecutor } from "@workflow/engine";
import { validateTriggerInput } from "@workflow/node-definitions";
export const execute: NodeExecutor = ({ input }) => ({
  out: validateTriggerInput(input),
});
