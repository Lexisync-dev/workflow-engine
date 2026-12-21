import type { NodeExecutor } from "@workflow/engine";
import { matchSwitch } from "@workflow/node-definitions";
import { data, resolveValue } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const item = data(ctx);
  const key = String(ctx.config.value);
  const actual =
    ctx.config.valueMode === "expression"
      ? resolveValue(ctx)
      : Object.hasOwn(item, key)
        ? item[key]
        : undefined;
  return Object.fromEntries(
    matchSwitch(ctx.config, actual).map((id) => [id, item]),
  );
};
