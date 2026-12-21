import type { NodeExecutor } from "@workflow/engine";
import type { PlaygroundKind } from "@workflow/types";
import { execute as condition } from "./flow-control/condition/execute";
import { execute as merge } from "./flow-control/merge/execute";
import { execute as httpRequest } from "./integrations/http-request/execute";
import { execute as output } from "./outputs/output/execute";
import { execute as math } from "./transformations/math/execute";
import { execute as set } from "./transformations/set/execute";
import { execute as manual } from "./triggers/manual/execute";
import { execute as webhook } from "./triggers/webhook/execute";
export const handlers: Record<PlaygroundKind, NodeExecutor> = {
  manual,
  webhook,
  httpRequest,
  set,
  math,
  condition,
  merge,
  output,
};
// Each capability requires explicit opt-in, even for newly registered handlers.
export const previewHandlers = { manual, set, math, condition, merge, output };
export const retryableKinds: ReadonlySet<string> = new Set([
  "manual",
  "webhook",
  "set",
  "math",
  "condition",
  "merge",
  "output",
]);
// Replay is opt-in, independently of executor registration.
export const replayableKinds: readonly PlaygroundKind[] = [
  "manual",
  "webhook",
  "math",
  "set",
  "condition",
  "merge",
  "output",
];
