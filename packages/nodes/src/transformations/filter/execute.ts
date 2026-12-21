import type { NodeExecutor } from "@workflow/engine";
import { filterItems, readCollection } from "@workflow/items";
import { checkJson, compileFilter } from "@workflow/node-definitions";
import { data } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const input = readCollection(data(ctx));
  const out = filterItems(input, compileFilter(ctx.config));
  checkJson(out);
  return { out };
};
