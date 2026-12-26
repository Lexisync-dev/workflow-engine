import { expect, test } from "bun:test";
import { inputPorts } from "@workflow/node-definitions";
import {
  fromDraft,
  tile,
  toDraft,
  wire,
} from "../features/workflow-builder/model/graph";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

test("Error Trigger is a root and requires a selected source before publishing", () => {
  const trigger = tile("errorTrigger", "failure", 0, 0);
  const nodes = [trigger, tile("output", "end", 280, 0)];
  const edges = [wire("failure", "end")];
  expect(inputPorts("errorTrigger")).toEqual([]);
  expect(validateCanvas(nodes, edges).valid).toBe(false);
  trigger.data.config.sourceWorkflowId = crypto.randomUUID();
  expect(validateCanvas(nodes, edges).valid).toBe(true);
  expect(
    fromDraft(toDraft({ name: "Alert", nodes, edges })).nodes[0].data.config,
  ).toEqual(trigger.data.config);
  expect(
    validateCanvas([...nodes, tile("manual", "start", 0, 200)], edges).valid,
  ).toBe(false);
});
