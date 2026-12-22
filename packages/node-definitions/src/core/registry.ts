import { policyDefaults, readPolicy, supportsPolicy } from "@workflow/errors";
import type {
  OutputPort,
  PlaygroundKind,
  PlaygroundNode,
} from "@workflow/types";
import { appendDefinition } from "../flow-control/append";
import { conditionDefinition } from "../flow-control/condition";
import { joinDefinition } from "../flow-control/join";
import { loopDefinition, loopSteps } from "../flow-control/loop-over-items";
import { mergeDefinition } from "../flow-control/merge";
import { switchDefinition } from "../flow-control/switch";
import { waitDefinition } from "../flow-control/wait";
import {
  httpRequestDefinition,
  validateHttpDraft,
} from "../integrations/http-request";
import { outputDefinition } from "../outputs/output";
import { respondToWebhookDefinition } from "../outputs/respond-to-webhook";
import { stopAndErrorDefinition } from "../outputs/stop-and-error";
import { aggregateDefinition, metricRules } from "../transformations/aggregate";
import { dateTimeDefinition } from "../transformations/date-time";
import { filterDefinition, filterRules } from "../transformations/filter";
import { flattenDefinition } from "../transformations/flatten";
import { groupByDefinition, groupKeys } from "../transformations/group-by";
import { limitDefinition } from "../transformations/limit";
import { mathDefinition } from "../transformations/math";
import { removeDuplicatesDefinition } from "../transformations/remove-duplicates";
import { setDefinition } from "../transformations/set";
import { sortDefinition, sortRules } from "../transformations/sort";
import { splitOutDefinition } from "../transformations/split-out";
import { textDefinition } from "../transformations/text";
import { errorTriggerDefinition } from "../triggers/error-trigger";
import { manualDefinition } from "../triggers/manual";
import { scheduleDefinition } from "../triggers/schedule";
import { validateWebhook, webhookDefinition } from "../triggers/webhook";
import type { InputPort, NodeDefinition } from "./node-definition";
import { checkJson, invalid, object } from "./validation";
export const definitions = {
  manual: manualDefinition,
  schedule: scheduleDefinition,
  errorTrigger: errorTriggerDefinition,
  webhook: webhookDefinition,
  httpRequest: httpRequestDefinition,
  set: setDefinition,
  math: mathDefinition,
  splitOut: splitOutDefinition,
  filter: filterDefinition,
  sort: sortDefinition,
  limit: limitDefinition,
  removeDuplicates: removeDuplicatesDefinition,
  groupBy: groupByDefinition,
  flatten: flattenDefinition,
  dateTime: dateTimeDefinition,
  text: textDefinition,
  aggregate: aggregateDefinition,
  loopOverItems: loopDefinition,
  wait: waitDefinition,
  condition: conditionDefinition,
  switch: switchDefinition,
  join: joinDefinition,
  append: appendDefinition,
  merge: mergeDefinition,
  stopAndError: stopAndErrorDefinition,
  respondToWebhook: respondToWebhookDefinition,
  output: outputDefinition,
} satisfies Record<PlaygroundKind, NodeDefinition>;
export function inputPorts(kind: PlaygroundKind): readonly InputPort[] {
  if (isTrigger(kind)) return [];
  const definition: NodeDefinition = definitions[kind];
  return definition.inputs ?? [{ id: "in", label: "Input" }];
}
export function outputPorts(
  kind: PlaygroundKind,
  config: Record<string, string> = definitions[kind].defaults,
): OutputPort[] {
  const definition: NodeDefinition = definitions[kind];
  if (supportsPolicy(kind) && config.onError === "route")
    return [
      { id: "out", label: "Success" },
      { id: "error", label: "Error", color: "var(--destructive)" },
    ];
  return (
    definition.resolvePorts?.(config) ??
    definition.ports.map((id) => ({ id, label: id }))
  );
}
export const ports = (kind: PlaygroundKind, config?: Record<string, string>) =>
  outputPorts(kind, config).map((p) => p.id);
export function portPosition(index: number, count: number) {
  return (index + 0.5) / count;
}
export function validateNode(
  { id, kind, config }: PlaygroundNode,
  draft: boolean,
) {
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(id) ||
    typeof kind !== "string" ||
    !Object.hasOwn(definitions, kind)
  )
    invalid("Invalid node ID or unsupported node type.");
  // Versions saved before expression support always use literal values.
  if (
    "valueMode" in definitions[kind].defaults &&
    object(config) &&
    !Object.hasOwn(config, "valueMode")
  )
    config = { ...config, valueMode: "fixed" };
  if (
    !object(config) ||
    Object.keys(config).some(
      (k) =>
        !Object.hasOwn(definitions[kind].defaults, k) &&
        !(supportsPolicy(kind) && Object.hasOwn(policyDefaults, k)),
    ) ||
    Object.keys(definitions[kind].defaults).some(
      (k) => typeof config[k] !== "string",
    )
  )
    invalid(`Invalid settings for ${kind}.`);
  if (supportsPolicy(kind) && !readPolicy(kind, config))
    invalid(
      "Choose a valid error policy, 0–5 local retries and a 0–3600 second delay.",
    );
  checkJson(config);
  if (kind === "webhook" && draft) validateWebhook(config, true);
  if (kind === "httpRequest") validateHttpDraft(config);
  if (draft) {
    if (kind === "append") appendDefinition.validate(config);
    if (kind === "filter") filterRules(config.rules);
    if (kind === "sort") sortRules(config.rules);
    if (kind === "groupBy") groupKeys(config.keys);
    if (kind === "aggregate") metricRules(config.metrics);
    if (kind === "loopOverItems") loopSteps(config.steps);
    outputPorts(kind, config);
    return;
  }
  definitions[kind].validate(config);
}

export function isTrigger(kind: string) {
  return (
    kind === "errorTrigger" ||
    kind === "manual" ||
    kind === "webhook" ||
    kind === "schedule"
  );
}
