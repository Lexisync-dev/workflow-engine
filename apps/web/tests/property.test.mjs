import { expect, test } from "bun:test";
import { definitions } from "@workflow/node-definitions";
import { visibleProperty } from "../features/workflow-builder/inspector/PropertyField";

test("schema visibility keeps hidden values and follows HTTP methods and wait mode", () => {
  const keys = (kind, config) =>
    definitions[kind].properties
      .filter((p) => visibleProperty(p, config))
      .map((p) => p.key);
  expect(keys("wait", { mode: "duration" })).toEqual([
    "mode",
    "amount",
    "unit",
  ]);
  expect(keys("wait", { mode: "until" })).toEqual(["mode", "until"]);
  expect(keys("httpRequest", { method: "GET" })).not.toContain("value");
  expect(keys("httpRequest", { method: "POST" })).toContain("value");
});
