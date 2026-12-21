import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const config = {
  ...definitions.join.defaults,
  leftKey: "customer.id",
  rightKey: "{{ $item.owner }}",
};
const left = { port: "left", value: splitOut([{ customer: { id: 2 } }]) },
  right = { port: "right", value: splitOut([{ owner: 2 }]) };
test("Join uses port identity and treats a skipped side as empty", () => {
  const ctx = { inputs: [right, left], config };
  expect(handlers.join(ctx)).toEqual({
    out: splitOut([{ customer: { id: 2 }, owner: 2 }]),
  });
  expect(previewHandlers.join(ctx)).toEqual(handlers.join(ctx));
  expect(
    handlers.join({ inputs: [left], config: { ...config, mode: "left" } }),
  ).toEqual({ out: left.value });
  expect(handlers.join({ inputs: [left], config })).toEqual({
    out: splitOut([]),
  });
  expect(
    handlers.join({ inputs: [right], config: { ...config, mode: "full" } }),
  ).toEqual({ out: right.value });
  expect(replayableKinds).toContain("join");
  expect(retryableKinds.has("join")).toBe(true);
});
test("Reject duplicate ports, bad settings and malformed collections", () => {
  for (const inputs of [
    [left, left],
    [{ ...right, port: "in" }],
    [{ ...left, value: null }],
  ])
    expect(() => handlers.join({ config, inputs })).toThrow();
  for (const patch of [
    { mode: "cross" },
    { collision: "skip" },
    { leftKey: "" },
    { rightKey: "{{ $json.id }}" },
    { limit: "1001" },
    { limit: "1.2" },
    { limit: "0" },
  ])
    expect(() =>
      validateNode(
        { id: "join", kind: "join", config: { ...config, ...patch } },
        false,
      ),
    ).toThrow();
});
