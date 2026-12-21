import type { NodeExecutor } from "@workflow/engine";
import { appendItems, orderedSources, readCollection } from "@workflow/items";
import { appendOrder, checkJson } from "@workflow/node-definitions";

export const execute: NodeExecutor = ({ inputs, config }) => {
  const branches = orderedSources(inputs, appendOrder(config));
  const out = appendItems(branches.map(({ value }) => readCollection(value)));
  checkJson(out);
  return { out };
};
