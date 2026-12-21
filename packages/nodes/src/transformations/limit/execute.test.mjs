import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

test("Limit is deterministic and defaults to the first item", () => {
  const input = splitOut(["A", "B"]);
  const ctx = {
    inputs: [{ value: input }],
    config: definitions.limit.defaults,
  };
  expect(handlers.limit(ctx)).toEqual({ out: splitOut(["A"]) });
  expect(previewHandlers.limit(ctx)).toEqual(handlers.limit(ctx));
  expect(retryableKinds.has("limit")).toBe(true);
  expect(replayableKinds).toContain("limit");
  expect(() =>
    handlers.limit({ ...ctx, inputs: [{ value: { items: [1, 2] } }] }),
  ).toThrow();
});
test("Limit accepts partial drafts but rejects malformed counts and directions for execution", () => {
  const node = (count, position = "first") => ({
    id: "take",
    kind: "limit",
    config: { count, position },
  });
  validateNode(node(""), true);
  for (const count of [
    "",
    " ",
    "-1",
    "1.5",
    "1e2",
    "1001",
    "0x10",
    "{{ $item }}",
  ])
    expect(() => validateNode(node(count), false)).toThrow();
  expect(() => validateNode(node("1", "middle"), false)).toThrow();
  validateNode(node("0", "last"), false);
  validateNode(node("1000"), false);
});
