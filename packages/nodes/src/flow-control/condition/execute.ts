import { compare } from "@workflow/conditions";
import type { NodeExecutor } from "@workflow/engine";
import { data, resolveValue } from "../../input";
export const execute: NodeExecutor = (ctx) => {
  const item = data(ctx);
  const actual = item[String(ctx.config.field)];
  const expected = resolveValue(ctx);
  if (expected !== null && typeof expected === "object") throw new TypeError();
  const op = ctx.config.operator;
  if (
    op !== "equals" &&
    (typeof actual !== "number" || typeof expected !== "number")
  )
    throw new TypeError();
  const pass = compare(
    actual,
    op === "equals" || op === "gte" ? op : "lt",
    expected,
  );
  return { [pass ? "yes" : "no"]: item };
};
