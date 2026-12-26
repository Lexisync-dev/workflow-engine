import { expect, test } from "bun:test";
import { definitions, isTrigger } from "@workflow/node-definitions";
import { insertChoices } from "../features/workflow-builder/canvas/edge-insertion";
import { catalog } from "../features/workflow-builder/nodes/node-catalog";

test("palette and canvas categories cover each available node and edge branch exactly once", () => {
  const kinds = catalog.flatMap((group) => group.kinds);
  expect(kinds.toSorted()).toEqual(Object.keys(definitions).sort());
  const choices = catalog.flatMap((group) =>
    insertChoices.filter((choice) => group.kinds.includes(choice.kind)),
  );
  expect(choices).toHaveLength(insertChoices.length);
  expect(choices.every((choice) => !isTrigger(choice.kind))).toBe(true);
  expect(
    choices
      .filter((choice) => choice.kind === "condition")
      .map((c) => c.port)
      .sort(),
  ).toEqual(["no", "yes"]);
});
