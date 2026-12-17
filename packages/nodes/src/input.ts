import type { NodeContext } from "@workflow/engine";
import { object } from "@workflow/node-definitions";
export function data({ inputs }: NodeContext) {
  const item = inputs[0]?.value;
  if (!object(item)) throw new TypeError();
  return item;
}
