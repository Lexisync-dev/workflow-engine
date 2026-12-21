import type { NodeExecutor } from "@workflow/engine";
import { checkJson, joinPlan } from "@workflow/node-definitions";
export const execute: NodeExecutor = ({ config, inputs }) => {
  const out = joinPlan(config, inputs).output();
  checkJson(out);
  return { out };
};
