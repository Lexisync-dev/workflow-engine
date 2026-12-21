import type { NodeExecutor } from "@workflow/engine";
import { splitOut } from "@workflow/items";
import { checkJson } from "@workflow/node-definitions";
import { data, resolveValue } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const input = data(ctx);
  const field = String(ctx.config.value);
  const out = splitOut(
    ctx.config.valueMode === "expression"
      ? resolveValue(ctx)
      : Object.hasOwn(input, field)
        ? input[field]
        : undefined,
  );
  checkJson(out);
  return { out };
};
