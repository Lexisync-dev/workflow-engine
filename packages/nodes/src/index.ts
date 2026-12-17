import type { NodeContext, NodeExecutor } from "@workflow/engine";
import { object, parse } from "@workflow/node-definitions";
import type { PlaygroundKind } from "@workflow/types";

function data({ inputs }: NodeContext) {
  const item = inputs[0]?.value;
  if (!object(item)) throw new TypeError();
  return item;
}
export const handlers: Record<PlaygroundKind, NodeExecutor> = {
  manual: ({ config }) => ({ out: parse(String(config.json)) }),
  set: (ctx) => ({
    out: {
      ...data(ctx),
      [String(ctx.config.field)]: parse(String(ctx.config.value)),
    },
  }),
  math: (ctx) => {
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
  },
  condition: (ctx) => {
    const item = data(ctx);
    const actual = item[String(ctx.config.field)];
    const expected = parse(String(ctx.config.value));
    const op = ctx.config.operator;
    if (
      op !== "equals" &&
      (typeof actual !== "number" || typeof expected !== "number")
    )
      throw new TypeError();
    const pass =
      op === "equals"
        ? actual === expected
        : op === "gte"
          ? Number(actual) >= Number(expected)
          : Number(actual) < Number(expected);
    return { [pass ? "yes" : "no"]: item };
  },
  merge: ({ inputs }) => ({
    out: Object.fromEntries(
      inputs.flatMap(({ value }) =>
        object(value) ? Object.entries(value) : [],
      ),
    ),
  }),
  output: (ctx) => ({ out: data(ctx) }),
};

// Replay is opt-in, independently of executor registration.
export const replayableKinds: readonly PlaygroundKind[] = [
  "manual",
  "math",
  "set",
  "condition",
  "merge",
  "output",
];
