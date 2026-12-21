import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { defaultSortRule, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const node = (rules) => ({
  id: "sort",
  kind: "sort",
  config: { rules: JSON.stringify(rules) },
});
test("Sort validates drafts and rejects invalid keys and unsafe paths", () => {
  const rule = defaultSortRule;
  for (const rules of [
    [],
    [rule, rule],
    [{ ...rule, direction: "high" }],
    [{ ...rule, type: "constructor" }],
    [{ ...rule, nulls: "random" }],
    Array.from({ length: 9 }, (_, i) => ({ ...rule, id: String(i) })),
  ]) {
    expect(() => validateNode(node(rules), true)).toThrow();
  }
  for (const field of [
    "",
    "{{ $item.__proto__ }}",
    "{{ $node['other'].json }}",
    "{{ $item.id() }}",
  ]) {
    const draft = node([{ ...rule, field }]);
    validateNode(draft, true);
    expect(() => validateNode(draft, false)).toThrow();
  }
});
test("Sort supports nested fields, item references and deterministic replay", () => {
  const input = splitOut([{ x: [1] }, { x: [2] }, { x: [2] }]);
  const ctx = {
    inputs: [{ value: input }],
    config: node([
      { ...defaultSortRule, field: "x[0]" },
      { ...defaultSortRule, id: "index", field: "{{ $index }}" },
    ]).config,
  };
  const expected = { out: { count: 3, items: [...input.items].reverse() } };
  expect(handlers.sort(ctx)).toEqual(expected);
  expect(previewHandlers.sort(ctx)).toEqual(expected);
  expect(retryableKinds.has("sort")).toBe(true);
  expect(replayableKinds).toContain("sort");
});
