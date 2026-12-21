import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const kind = "removeDuplicates";
test("selected fields support nested paths and item references and replay deterministically", () => {
  const input = splitOut([
    { a: { id: 1 }, b: false },
    { a: { id: 1 }, b: true },
    { a: { id: 1 }, b: false, extra: 2 },
  ]);
  const ctx = {
    inputs: [{ value: input }],
    config: { compare: "fields", fields: "a.id\n{{ $item.b }}", keep: "last" },
  };
  const expected = { out: { count: 2, items: input.items.slice(1) } };
  expect(handlers[kind](ctx)).toEqual(expected);
  expect(previewHandlers[kind](ctx)).toEqual(expected);
  expect(
    handlers[kind]({ ...ctx, config: definitions[kind].defaults }),
  ).toEqual({ out: input });
  expect(retryableKinds.has(kind)).toBe(true);
  expect(replayableKinds).toContain(kind);
  expect(() =>
    handlers[kind]({ ...ctx, inputs: [{ value: { items: [] } }] }),
  ).toThrow();
});
test("incomplete drafts are editable and invalid settings block publishing", () => {
  const node = {
    id: "dedup",
    kind,
    config: { compare: "fields", fields: "", keep: "first" },
  };
  validateNode(node, true);
  for (const fields of [
    "",
    "id\nid",
    "__proto__",
    "{{ $node['bad'].json }}",
    "{{ $item.run() }}",
    Array.from({ length: 9 }, (_, i) => `a${i}`).join("\n"),
  ]) {
    node.config.fields = fields;
    expect(() => validateNode(node, false)).toThrow();
  }
  for (const patch of [{ keep: "both" }, { compare: "other" }]) {
    expect(() =>
      validateNode(
        { ...node, config: { ...definitions[kind].defaults, ...patch } },
        false,
      ),
    ).toThrow();
  }
});
