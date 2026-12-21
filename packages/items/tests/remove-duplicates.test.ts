import { expect, test } from "bun:test";
import {
  type DuplicateOptions,
  readCollection,
  removeDuplicates,
  splitOut,
} from "../src";

const whole: DuplicateOptions = { keep: "first", fields: [] };
test("whole JSON compares nested object keys independently of order, preserves array order and scalar types", () => {
  const input = splitOut([
    { a: [{ b: 1, c: 2 }], d: 3 },
    { d: 3, a: [{ c: 2, b: 1 }] },
    [1, 2],
    [2, 1],
    "1",
    1,
    false,
    null,
    null,
    JSON.parse('{"__proto__":1}'),
    {},
  ]);
  const before = structuredClone(input);
  const { out } = removeDuplicates(input, whole);
  expect(out.items.map((i) => i.index)).toEqual([0, 2, 3, 4, 5, 6, 7, 9, 10]);
  expect(input).toEqual(before);
  expect(removeDuplicates(out, whole).out).toEqual(out);
  expect(removeDuplicates(splitOut([]), whole)).toEqual({
    out: splitOut([]),
    missing: [],
  });
});
test("last occurrence follows the current order and keeps unique source indexes", () => {
  const input = readCollection({
    count: 4,
    items: [
      { index: 4, json: "A" },
      { index: 9, json: "B" },
      { index: 0, json: "A" },
      { index: 2, json: "C" },
    ],
  });
  const { out } = removeDuplicates(input, { keep: "last", fields: [] });
  expect(out.items.map((i) => i.index)).toEqual([9, 0, 2]);
  expect(out.count).toBe(3);
  expect(input.items.map((i) => i.index)).toEqual([4, 9, 0, 2]);
});
test("composite fields do not collide and missing keys stay separate from nulls", () => {
  const input = splitOut([
    ["a|b", "c"],
    ["a", "b|c"],
    ["a|b", "c"],
    ["x"],
    ["x"],
    ["x", null],
    ["x", null],
  ]);
  const fields: DuplicateOptions["fields"] = [0, 1].map(
    (i) => (json) => (Array.isArray(json) ? json[i] : undefined),
  );
  const { out, missing } = removeDuplicates(input, { keep: "first", fields });
  expect(missing).toEqual([3, 4]);
  expect(out.items.map((i) => i.index)).toEqual([0, 1, 3, 4, 5]);
});
