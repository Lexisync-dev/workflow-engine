import type { PlaygroundKind, PlaygroundNode } from "@workflow/types";
import { conditionDefinition } from "../flow-control/condition";
import { mergeDefinition } from "../flow-control/merge";
import {
  httpRequestDefinition,
  validateHttpDraft,
} from "../integrations/http-request";
import { outputDefinition } from "../outputs/output";
import { mathDefinition } from "../transformations/math";
import { setDefinition } from "../transformations/set";
import { manualDefinition } from "../triggers/manual";
import { scheduleDefinition } from "../triggers/schedule";
import { validateWebhook, webhookDefinition } from "../triggers/webhook";
import { checkJson, invalid, object } from "./validation";
export const definitions = {
  manual: manualDefinition,
  schedule: scheduleDefinition,
  webhook: webhookDefinition,
  httpRequest: httpRequestDefinition,
  set: setDefinition,
  math: mathDefinition,
  condition: conditionDefinition,
  merge: mergeDefinition,
  output: outputDefinition,
} satisfies Record<PlaygroundKind, import("./node-definition").NodeDefinition>;
export const ports = (kind: PlaygroundKind): readonly string[] =>
  definitions[kind].ports;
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
    Object.keys(config).length !==
      Object.keys(definitions[kind].defaults).length ||
    Object.keys(definitions[kind].defaults).some(
      (k) => typeof config[k] !== "string",
    )
  )
    invalid(`Invalid settings for ${kind}.`);
  checkJson(config);
  if (kind === "webhook" && draft) validateWebhook(config, true);
  if (kind === "httpRequest") validateHttpDraft(config);
  if (draft) return;
  definitions[kind].validate(config);
}

export function isTrigger(kind: string) {
  return kind === "manual" || kind === "webhook" || kind === "schedule";
}
