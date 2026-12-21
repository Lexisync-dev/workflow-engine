import type { NodeExecutor } from "@workflow/engine";
import { aggregateItems, readCollection } from "@workflow/items";
import { aggregateOptions, checkJson } from "@workflow/node-definitions";
import { data } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const input = readCollection(data(ctx));
  const out = aggregateItems(input, aggregateOptions(ctx.config));
  checkJson(out);
  return { out };
};
