import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../index";

test("Append orders active branches consistently and rejects non-collections", () => {
  const inputs = ["z", "a"].map((source) => ({
    source,
    value: splitOut([source]),
  }));
  const config = { order: "asc" };
  expect(handlers.append({ inputs, config })).toEqual({
    out: splitOut(["a", "z"]),
  });
  expect(previewHandlers.append({ inputs, config: { order: "desc" } })).toEqual(
    { out: splitOut(["z", "a"]) },
  );
  expect(() =>
    handlers.append({ inputs, config: { order: "random" } }),
  ).toThrow();
  expect(() =>
    handlers.append({
      inputs: [...inputs, { source: "b", value: {} }],
      config,
    }),
  ).toThrow();
  expect(replayableKinds).toContain("append");
  expect(retryableKinds.has("append")).toBe(true);
});
