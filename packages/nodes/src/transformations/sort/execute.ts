import type { NodeExecutor } from "@workflow/engine";
import { readCollection, sortItems } from "@workflow/items";
import { checkJson, compileSort } from "@workflow/node-definitions";
import { data } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const input = readCollection(data(ctx));
  const out = sortItems(input, compileSort(ctx.config));
  checkJson(out);
  return { out };
};
