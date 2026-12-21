import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

test("Condition still fails invalid ranges while Switch ignores an incompatible field", () => {
  const inputs = [{ value: { total: "150" } }];
  expect(() =>
    handlers.condition({ inputs, config: definitions.condition.defaults }),
  ).toThrow(TypeError);
  const config = {
    ...definitions.switch.defaults,
    value: "total",
    rules: JSON.stringify([
      {
        id: "case_amount",
        operator: "gte",
        value: "100",
        color: "#335599",
        label: "Large",
      },
    ]),
  };
  expect(handlers.switch({ inputs, config })).toEqual({
    fallback: inputs[0].value,
  });
});
test("Filter keeps item identities across repeated runs, reads the original index and rejects raw arrays", () => {
  const input = splitOut([null, "x", false, "x"]);
  const config = {
    mode: "all",
    rules: JSON.stringify([
      { id: "position", field: "{{ $index }}", operator: "gt", value: "1" },
      { id: "text", field: "{{ $item }}", operator: "equals", value: "x" },
    ]),
  };
  const ctx = { inputs: [{ value: input }], config };
  const expected = { out: { count: 1, items: [{ index: 3, json: "x" }] } };
  expect(handlers.filter(ctx)).toEqual(expected);
  expect(previewHandlers.filter(ctx)).toEqual(expected);
  expect(input.count).toBe(4);
  expect(
    handlers.filter({ ...ctx, inputs: [{ value: splitOut([]) }] }),
  ).toEqual({ out: splitOut([]) });
  expect(() =>
    handlers.filter({ ...ctx, inputs: [{ value: { items: [1, 2] } }] }),
  ).toThrow();
  expect(retryableKinds.has("filter")).toBe(true);
  expect(replayableKinds).toContain("filter");
});
test("Filter drafts allow incomplete fields while rejecting malformed rules", () => {
  const rule = { id: "first", field: "", operator: "equals", value: "" };
  const node = {
    id: "f",
    kind: "filter",
    config: { mode: "all", rules: JSON.stringify([rule]) },
  };
  validateNode(node, true);
  expect(() => validateNode(node, false)).toThrow();
  for (const rules of [
    [rule, rule],
    [{ ...rule, operator: "custom" }],
    Array.from({ length: 9 }, (_, i) => ({ ...rule, id: String(i) })),
  ]) {
    node.config.rules = JSON.stringify(rules);
    expect(() => validateNode(node, true)).toThrow();
  }
});
