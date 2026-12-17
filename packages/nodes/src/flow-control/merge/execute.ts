import type { NodeExecutor } from "@workflow/engine";
import { object } from "@workflow/node-definitions";
export const execute: NodeExecutor = ({ inputs }) => ({
  out: Object.fromEntries(
    inputs.flatMap(({ value }) => (object(value) ? Object.entries(value) : [])),
  ),
});
