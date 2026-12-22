import type { NodeExecutor } from "@workflow/engine";
import type { PlaygroundKind } from "@workflow/types";
import { execute as append } from "./flow-control/append/execute";
import { execute as condition } from "./flow-control/condition/execute";
import { execute as join } from "./flow-control/join/execute";
import { execute as loopOverItems } from "./flow-control/loop-over-items/execute";
import { execute as merge } from "./flow-control/merge/execute";
import { execute as routeSwitch } from "./flow-control/switch/execute";
import { execute as wait } from "./flow-control/wait/execute";
import { execute as httpRequest } from "./integrations/http-request/execute";
import { execute as output } from "./outputs/output/execute";
import { execute as respondToWebhook } from "./outputs/respond-to-webhook/execute";
import { execute as stopAndError } from "./outputs/stop-and-error/execute";
import { execute as aggregate } from "./transformations/aggregate/execute";
import { execute as filter } from "./transformations/filter/execute";
import { execute as limit } from "./transformations/limit/execute";
import { execute as math } from "./transformations/math/execute";
import { execute as removeDuplicates } from "./transformations/remove-duplicates/execute";
import { execute as set } from "./transformations/set/execute";
import { execute as sort } from "./transformations/sort/execute";
import { execute as splitOut } from "./transformations/split-out/execute";
import { transformation } from "./transformations/transform";
import { execute as eventTrigger } from "./triggers/event/execute";
import { execute as manual } from "./triggers/manual/execute";

const groupBy = transformation("groupBy");
const flatten = transformation("flatten");
const dateTime = transformation("dateTime");
const text = transformation("text");
export const handlers: Record<PlaygroundKind, NodeExecutor> = {
  manual,
  webhook: eventTrigger,
  schedule: eventTrigger,
  errorTrigger: eventTrigger,
  httpRequest,
  set,
  math,
  splitOut,
  filter,
  sort,
  limit,
  removeDuplicates,
  groupBy,
  flatten,
  dateTime,
  text,
  aggregate,
  loopOverItems,
  wait,
  condition,
  switch: routeSwitch,
  join,
  append,
  merge,
  respondToWebhook,
  stopAndError,
  output,
};
// Each capability requires explicit opt-in, even for newly registered handlers.
export const previewHandlers = {
  manual,
  schedule: eventTrigger,
  errorTrigger: eventTrigger,
  set,
  math,
  splitOut,
  filter,
  sort,
  limit,
  removeDuplicates,
  groupBy,
  flatten,
  dateTime,
  text,
  aggregate,
  loopOverItems,
  wait,
  condition,
  switch: routeSwitch,
  join,
  append,
  merge,
  stopAndError,
  output,
};
export const retryableKinds: ReadonlySet<string> = new Set([
  "manual",
  "webhook",
  "schedule",
  "errorTrigger",
  "set",
  "math",
  "splitOut",
  "filter",
  "sort",
  "limit",
  "removeDuplicates",
  "groupBy",
  "flatten",
  "dateTime",
  "text",
  "aggregate",
  "loopOverItems",
  "wait",
  "condition",
  "switch",
  "join",
  "append",
  "merge",
  "output",
]);
// Replay is opt-in, independently of executor registration.
export const replayableKinds: readonly PlaygroundKind[] = [
  "manual",
  "webhook",
  "schedule",
  "errorTrigger",
  "math",
  "splitOut",
  "filter",
  "sort",
  "limit",
  "removeDuplicates",
  "groupBy",
  "flatten",
  "dateTime",
  "text",
  "aggregate",
  "loopOverItems",
  "set",
  "wait",
  "condition",
  "switch",
  "join",
  "append",
  "merge",
  "respondToWebhook",
  "stopAndError",
  "output",
];
