import type { NodeExecutor } from "@workflow/engine";
import { data } from "../../input";
export const execute: NodeExecutor = (ctx) => {
  const item = data(ctx);
  const field = String(ctx.config.field);
  const current = item[field];
  const operand = Number(ctx.config.value);
  if (typeof current !== "number") throw new TypeError();
  const value =
    ctx.config.operator === "multiply"
      ? current * operand
      : ctx.config.operator === "add"
        ? current + operand
        : current - operand;
  return { out: { ...item, [field]: value } };
};
