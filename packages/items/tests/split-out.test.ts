import { expect, test } from "bun:test";
import { ItemError, maxItems, splitOut } from "../src";

test("preserves order, duplicates, nested arrays and JSON types without changing input", () => {
  const values = [{ id: 2 }, false, 0, null, "x", [1], { id: 2 }];
  const before = structuredClone(values);
  expect(splitOut(values)).toEqual({
    count: 7,
    items: before.map((json, index) => ({ index, json })),
  });
  expect(values).toEqual(before);
  expect(splitOut([])).toEqual({ count: 0, items: [] });
});
test("rejects missing and non-array inputs", () => {
  for (const value of [undefined, null, "[]", {}, false, 1])
    expect(() => splitOut(value)).toThrow(ItemError);
});
test("limits both items and UTF-8 output size including wrappers", () => {
  expect(splitOut(Array(maxItems).fill(0)).count).toBe(maxItems);
  expect(() => splitOut(Array(maxItems + 1).fill(0))).toThrow(ItemError);
  expect(() => splitOut(["é".repeat(131072)])).toThrow(ItemError);
});
