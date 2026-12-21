import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { definitions, validateNode } from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../registry";

function execute(kind, input, settings = {}) {
  const config = { ...definitions[kind].defaults, ...settings };
  validateNode({ kind, id: kind, config }, false);
  const ctx = { config, inputs: [{ value: input }] };
  const result = handlers[kind](ctx);
  expect(previewHandlers[kind](ctx)).toEqual(result);
  expect(retryableKinds.has(kind)).toBe(true);
  expect(replayableKinds).toContain(kind);
  return result.out;
}
test("Nested composite groups round trip through a custom array field", () => {
  const a = { customer: { id: 1 }, market: "east" },
    b = { ...a, market: "west" };
  const keys = JSON.stringify([
    { id: "a", field: "customer.id", name: "buyer" },
    { id: "b", field: "market", name: "region" },
  ]);
  const groups = execute("groupBy", splitOut([a, b, a]), {
    keys,
    itemsField: "orders",
  });
  expect(groups).toEqual(
    splitOut([
      { buyer: 1, region: "east", orders: [a, a] },
      { buyer: 1, region: "west", orders: [b] },
    ]),
  );
  expect(execute("flatten", groups, { field: "orders" })).toEqual(
    splitOut([a, a, b]),
  );
  expect(() =>
    execute("groupBy", splitOut([]), { keys, itemsField: "region" }),
  ).toThrow();
  expect(() => execute("flatten", groups, { depth: "0" })).toThrow();
});
test("Date & Time normalizes offsets, leap days and epoch zero consistently", () => {
  const date = (date, operation, settings = {}) =>
    execute("dateTime", { date }, { scope: "object", operation, ...settings })
      .date;
  expect(date("2024-03-01T01:00:00+02:00", "date")).toBe("2024-02-29");
  expect(date("2024-03-01", "shift", { amount: "-1" })).toBe(
    "2024-02-29T00:00:00.000Z",
  );
  expect(date(0, "iso")).toBe("1970-01-01T00:00:00.000Z");
  expect(date("1970-01-01", "epoch")).toBe(0);
  expect(date(123456, "time")).toBe("00:02:03");
  expect(date(123456, "start")).toBe("1970-01-01T00:00:00.000Z");
  for (const bad of ["2023-02-29", "2024-01-01T01:00:00", null, 1.5])
    expect(() => date(bad, "iso")).toThrow();
});
test("Text operations preserve Unicode code points and replace literally", () => {
  const text = (text, operation, settings = {}) =>
    execute("text", { text }, { scope: "object", operation, ...settings }).text;
  expect(text(" a ", "trim")).toBe("a");
  expect(text("a🌊b", "slice", { start: "1", end: "2" })).toBe("🌊");
  expect(text("🌊", "length")).toBe(1);
  expect(text("a.a", "replace", { find: ".", replacement: "$&" })).toBe("a$&a");
  expect(text("a,b", "split")).toEqual(["a", "b"]);
  expect(text("AB", "lower")).toBe("ab");
  expect(() => text("x", "split", { find: "" })).toThrow();
  expect(() =>
    text("a".repeat(2000), "replace", {
      find: "a",
      replacement: "b".repeat(500),
    }),
  ).toThrow("256 KiB");
  expect(() => text("x", "trim", { output: "__proto__" })).toThrow();
});
test("Field transforms preserve source indexes and never mutate input", () => {
  const input = splitOut([{ record: { title: "abc" } }]);
  input.items[0].index = 6;
  const out = execute("text", input, {
    field: "record.title",
    operation: "upper",
    output: "title",
  });
  expect(out.items[0]).toEqual({
    index: 6,
    json: { record: { title: "abc" }, title: "ABC" },
  });
  expect(input.items[0].json.title).toBeUndefined();
  expect(() => execute("text", input, { field: "missing" })).toThrow();
});
