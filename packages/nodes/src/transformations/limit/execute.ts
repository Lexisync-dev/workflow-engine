import type { NodeExecutor } from "@workflow/engine";
import { limitItems, readCollection } from "@workflow/items";
import { checkJson, limitOptions } from "@workflow/node-definitions";
import { data } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const input = readCollection(data(ctx));
  const out = limitItems(input, limitOptions(ctx.config));
  checkJson(out);
  return { out };
};
