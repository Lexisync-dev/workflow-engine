import { expect, test } from "bun:test";
import { flattenItems, type GroupOptions, groupItems, splitOut } from "../src";

const options: GroupOptions = {
  keys: [
    {
      name: "key",
      select: (json) =>
        json && typeof json === "object" && !Array.isArray(json)
          ? json.id
          : undefined,
    },
  ],
  missing: "error",
  itemsField: "rows",
  maxSize: 1000,
};
test("Group By preserves typed keys, first-seen order and each original record", () => {
  const input = splitOut([
    { id: 1, x: 1 },
    { id: "1" },
    { id: 1, x: 2 },
    { id: null },
  ]);
  expect(groupItems(input, options)).toEqual(
    splitOut([
      {
        key: 1,
        rows: [
          { id: 1, x: 1 },
          { id: 1, x: 2 },
        ],
      },
      { key: "1", rows: [{ id: "1" }] },
      { key: null, rows: [{ id: null }] },
    ]),
  );
  expect(() => groupItems(input, { ...options, maxSize: 1 })).toThrow(
    "Group exceeds",
  );
  expect(groupItems(splitOut([]), options)).toEqual(splitOut([]));
});
test("Missing keys can fail, skip, or share a group with null", () => {
  const input = splitOut([{}, { id: null }]);
  expect(() => groupItems(input, options)).toThrow("Missing");
  expect(groupItems(input, { ...options, missing: "skip" })).toEqual(
    splitOut([{ key: null, rows: [{ id: null }] }]),
  );
  expect(groupItems(input, { ...options, missing: "null" })).toEqual(
    splitOut([{ key: null, rows: [{}, { id: null }] }]),
  );
  expect(() => groupItems(splitOut([{ id: [] }]), options)).toThrow("scalar");
});
test("Array flattening respects depth, reindexes and enforces the combined limit", () => {
  const input = splitOut([[1, [2, [3]]], [], [4]]);
  const flatten = (depth: number) =>
    flattenItems(input, { mode: "array", depth, select: (v) => v });
  expect(flatten(1)).toEqual(splitOut([1, [2, [3]], 4]));
  expect(flatten(2)).toEqual(splitOut([1, 2, [3], 4]));
  expect(flatten(3)).toEqual(splitOut([1, 2, 3, 4]));
  expect(() =>
    flattenItems(splitOut([Array(1001).fill(1)]), {
      mode: "array",
      depth: 1,
      select: (v) => v,
    }),
  ).toThrow("1000");
});
test("Objects retain indexes and arrays, reject ambiguous paths and bound repeated prefixes", () => {
  const input = splitOut([{ a: { b: { c: [4] }, d: {} } }]);
  input.items[0].index = 7;
  const opts = { mode: "object" as const, depth: 1, separator: "." };
  expect(flattenItems(input, opts).items).toEqual([
    { index: 7, json: { "a.b": { c: [4] }, "a.d": {} } },
  ]);
  expect(() =>
    flattenItems(splitOut([{ a: { b: 1 }, "a.b": 2 }]), opts),
  ).toThrow("collide");
  expect(() =>
    flattenItems(
      splitOut([{ ["a".repeat(100000)]: { b: 1, c: 2, d: 3 } }]),
      opts,
    ),
  ).toThrow("256 KiB");
});
