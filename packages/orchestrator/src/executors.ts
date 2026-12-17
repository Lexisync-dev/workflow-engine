import type { Executors } from "@workflow/engine";
import { handlers } from "@workflow/nodes";

export const executors: Executors = {
  ...handlers,
  manual: (ctx) =>
    ctx.config.json === undefined ? { out: ctx.input } : handlers.manual(ctx),
};
