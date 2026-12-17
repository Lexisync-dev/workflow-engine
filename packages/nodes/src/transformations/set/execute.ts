import type { NodeExecutor } from "@workflow/engine";
import { parse } from "@workflow/node-definitions";
import { data } from "../../input";
export const execute: NodeExecutor = (ctx) => ({
  out: {
    ...data(ctx),
    [String(ctx.config.field)]: parse(String(ctx.config.value)),
  },
});
