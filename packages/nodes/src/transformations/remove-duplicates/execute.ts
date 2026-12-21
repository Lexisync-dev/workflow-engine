import type { NodeExecutor } from "@workflow/engine";
import { readCollection, removeDuplicates } from "@workflow/items";
import { checkJson, duplicateOptions } from "@workflow/node-definitions";
import { data } from "../../input";

export const execute: NodeExecutor = (ctx) => {
  const input = readCollection(data(ctx));
  const { out } = removeDuplicates(input, duplicateOptions(ctx.config));
  checkJson(out);
  return { out };
};
