import { expect, test } from "bun:test";
import { filterItems, ItemError, readCollection, splitOut } from "../src";

test("chained filters preserve original indexes, duplicates and empty collections", () => {
  const input = splitOut(["x", "y", "x"]);
  const first = filterItems(input, (item) => item.json === "x");
  expect(first).toEqual({
    count: 2,
    items: [
      { index: 0, json: "x" },
      { index: 2, json: "x" },
    ],
  });
  expect(
    filterItems(readCollection(first), (item) => item.index === 2),
  ).toEqual({ count: 1, items: [{ index: 2, json: "x" }] });
  expect(filterItems(first, () => false)).toEqual(splitOut([]));
  expect(input.count).toBe(3);
});
test("invalid and duplicate collection envelopes fail", () => {
  const row = { index: 1, json: null };
  for (const value of [
    { count: 1, items: [] },
    { count: 2, items: [row, row] },
    { count: 1, items: [{ index: 0 }] },
    { count: 2, items: [row, { index: -1, json: 1 }] },
  ])
    expect(() => readCollection(value)).toThrow(ItemError);
});
