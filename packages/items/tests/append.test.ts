import { expect, test } from "bun:test";
import { appendItems, orderedSources, splitOut } from "../src";

test("Append preserves duplicates, normalizes source indexes and leaves branches intact", () => {
  const first = splitOut([1, 2]);
  first.items.reverse();
  const second = splitOut([1, null]);
  expect(appendItems([first, splitOut([]), second])).toEqual(
    splitOut([2, 1, 1, null]),
  );
  expect(first.items[0].index).toBe(1);
  expect(appendItems([splitOut([])])).toEqual(splitOut([]));
  const sources = [{ source: "b" }, { source: "a" }];
  expect(orderedSources(sources, "asc")).toEqual([
    { source: "a" },
    { source: "b" },
  ]);
  expect(orderedSources(sources, "desc")).toEqual(sources);
});
test("Append enforces combined collection limits", () => {
  expect(() => appendItems([])).toThrow();
  const full = splitOut(Array(1000).fill(1));
  expect(() => appendItems([full, full])).toThrow("1000");
  const large = splitOut(["🍏".repeat(40000)]);
  expect(() => appendItems([large, large])).toThrow("256 KiB");
});
