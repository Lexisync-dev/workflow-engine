import type { NodeExecutor } from "@workflow/engine";
import { parse } from "@workflow/node-definitions";
export const execute: NodeExecutor = ({ config }) => ({
  out: parse(String(config.json)),
});
