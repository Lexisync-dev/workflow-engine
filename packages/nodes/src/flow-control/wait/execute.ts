import type { NodeExecutor } from "@workflow/engine";
// The durable runtime handles suspension before invoking this pass-through.
export const execute: NodeExecutor = ({ inputs }) => ({ out: inputs[0].value });
