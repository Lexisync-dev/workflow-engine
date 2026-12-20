import { BadRequestException } from "@nestjs/common";
import type { PlaygroundDraft, PlaygroundGraph } from "@workflow/contracts";
import {
  CanvasAnnotationsSchema,
  DraftMetadataSchema,
  graphIssues,
} from "@workflow/contracts";
import {
  checkJson,
  parse,
  ValidationError,
  validateTriggerInput as validateInput,
} from "@workflow/node-definitions";

function invalid(message: string): never {
  throw new BadRequestException(message);
}
function validated<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ValidationError) invalid(e.message);
    throw e;
  }
}
export function validateTriggerInput(value: unknown) {
  return validated(() => validateInput(value));
}
export function resolveTriggerInput(
  run: { input: unknown; useRunInput: boolean },
  configured: unknown,
) {
  return validateTriggerInput(
    run.useRunInput || configured === undefined
      ? run.input
      : parse(String(configured)),
  );
}

export function validateDraft(body: PlaygroundDraft) {
  const metadata = DraftMetadataSchema.safeParse(body);
  if (!metadata.success) invalid(metadata.error.issues[0].message);
  validated(() => checkJson(body.name));
  validateGraph(body, true);
  const annotations = CanvasAnnotationsSchema.optional().safeParse(
    body.annotations,
  );
  if (!annotations.success) invalid("Invalid canvas notes or groups.");
  const ids = new Set(body.nodes.map((n) => n.id));
  for (const item of annotations.data ?? [])
    if (item.type === "group" && item.nodeIds.some((id) => !ids.has(id)))
      invalid("Groups must reference existing nodes.");
  for (const { label } of body.nodes) validated(() => checkJson(label));
}

export function validateGraph(graph: PlaygroundGraph, draft = false) {
  const [issue] = graphIssues(graph, draft);
  if (issue) invalid(issue.message);
}
