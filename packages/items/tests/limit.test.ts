import { expect, test } from "bun:test";
import {
  ItemError,
  limitItems,
  maxItems,
  readCollection,
  splitOut,
} from "../src";

test("first and last use current order and retain original source indexes", () => {
  const items = [
    { index: 9, json: "A" },
    { index: 4, json: "B" },
    { index: 7, json: "A" },
  ];
  const input = readCollection({ count: 3, items });
  expect(limitItems(input, { position: "first", count: 2 })).toEqual({
    count: 2,
    items: items.slice(0, 2),
  });
  expect(limitItems(input, { position: "last", count: 2 })).toEqual({
    count: 2,
    items: items.slice(1),
  });
  expect(input).toEqual({ count: 3, items });
});
test("zero, empty and oversized limits keep a valid envelope", () => {
  const input = splitOut([1, 2, 3]);
  for (const position of ["first", "last"] as const) {
    expect(limitItems(input, { position, count: 0 })).toEqual(splitOut([]));
    expect(limitItems(splitOut([]), { position, count: 1 })).toEqual(
      splitOut([]),
    );
    expect(limitItems(input, { position, count: maxItems })).toEqual(input);
    for (const count of [-1, 0.5, NaN, Infinity, maxItems + 1])
      expect(() => limitItems(input, { position, count })).toThrow(ItemError);
  }
});
