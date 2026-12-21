import { expect, test } from "bun:test";
import {
  filterItems,
  type ItemCollection,
  ItemError,
  readCollection,
  type SortKey,
  sortItems,
  splitOut,
} from "../src";

const key: SortKey = {
  type: "number",
  direction: "asc",
  nulls: "last",
  select: (json) => json,
};
const indexes = (input: ItemCollection) => input.items.map((i) => i.index);
test("reordering preserves source identity, stable ties and input immutability", () => {
  const input = splitOut([2, 1, 2, null, 0]);
  const before = structuredClone(input);
  const reverse = sortItems(input, [
    { ...key, direction: "desc", select: (_, index) => index },
  ]);
  expect(indexes(reverse)).toEqual([4, 3, 2, 1, 0]);
  const sorted = sortItems(readCollection(reverse), [key]);
  expect(indexes(sorted)).toEqual([4, 1, 2, 0, 3]);
  expect(
    indexes(filterItems(readCollection(sorted), (i) => i.json === 2)),
  ).toEqual([2, 0]);
  expect(input).toEqual(before);
  expect(indexes(reverse)).toEqual([4, 3, 2, 1, 0]);
  expect(sortItems(splitOut([]), [key])).toEqual(splitOut([]));
});
test("multi-key priority, null placement and missing values are independent of direction", () => {
  const rows = splitOut([
    { rank: 1, name: "Z" },
    { rank: null, name: "B" },
    { name: "A" },
    { rank: 1, name: "B" },
    { rank: 2, name: "C" },
  ]);
  const rank: SortKey = {
    ...key,
    direction: "desc",
    select: (row) =>
      row && typeof row === "object" && !Array.isArray(row)
        ? row.rank
        : undefined,
  };
  const name: SortKey = {
    ...key,
    type: "string",
    select: (row) =>
      row && typeof row === "object" && !Array.isArray(row)
        ? row.name
        : undefined,
  };
  expect(indexes(sortItems(rows, [rank, name]))).toEqual([4, 3, 0, 2, 1]);
  expect(indexes(sortItems(rows, [{ ...rank, nulls: "first" }, name]))).toEqual(
    [2, 1, 4, 3, 0],
  );
  expect(indexes(sortItems(rows, [name, rank]))).toEqual([2, 3, 1, 4, 0]);
});
test("deterministic text, boolean and date comparison with strict types", () => {
  expect(
    indexes(sortItems(splitOut(["a", "Z", "A"]), [{ ...key, type: "string" }])),
  ).toEqual([2, 1, 0]);
  expect(
    indexes(
      sortItems(splitOut([true, false, true]), [{ ...key, type: "boolean" }]),
    ),
  ).toEqual([1, 0, 2]);
  const date: SortKey = { ...key, type: "date" };
  expect(
    indexes(
      sortItems(
        splitOut([
          "2026-01-01",
          "2026-01-01T01:00:00+02:00",
          "2025-12-31T19:00:00-05:00",
        ]),
        [date],
      ),
    ),
  ).toEqual([1, 0, 2]);
  expect(() => sortItems(splitOut(["2025-02-29"]), [date])).toThrow(ItemError);
  expect(() => sortItems(splitOut(["9"]), [key])).toThrow(ItemError);
  expect(() => sortItems(splitOut([{}]), [key])).toThrow(ItemError);
});
