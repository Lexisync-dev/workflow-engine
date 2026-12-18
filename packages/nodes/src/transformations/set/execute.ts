import type { NodeExecutor } from "@workflow/engine";
import { checkJson } from "@workflow/node-definitions";
import { data, resolveValue } from "../../input";
export const execute: NodeExecutor = (ctx) => {
  const out = { ...data(ctx), [String(ctx.config.field)]: resolveValue(ctx) };
  // Copying the whole input into a new field repeatedly can double each result.
  if (ctx.config.valueMode === "expression") {
    checkJson(out);
    if (JSON.stringify(out).length > 262144) throw new RangeError();
  }
  return { out };
};
