import { expect, test } from "bun:test";
import { aggregateItems, ItemError, type Metric, splitOut } from "../src";

const count: Metric = { operation: "count", name: "rows" };
const metrics: Metric[] = [
  count,
  ...(["sum", "average", "min", "max"] as const).map(
    (operation): Metric => ({
      operation,
      name: operation,
      select: (json) => json,
    }),
  ),
];
test("summaries ignore nulls in numeric metrics, count rows and preserve input", () => {
  const input = splitOut([4, -2, null, 1]);
  const before = structuredClone(input);
  expect(aggregateItems(input, { metrics })).toEqual(
    splitOut([{ rows: 4, sum: 3, average: 1, min: -2, max: 4 }]),
  );
  expect(input).toEqual(before);
  expect(aggregateItems(splitOut([]), { metrics })).toEqual(
    splitOut([{ rows: 0, sum: 0, average: null, min: null, max: null }]),
  );
  expect(aggregateItems(splitOut([null]), { metrics })).toEqual(
    splitOut([{ rows: 1, sum: 0, average: null, min: null, max: null }]),
  );
  expect(aggregateItems(splitOut([]), { metrics, groupBy: (v) => v })).toEqual(
    splitOut([]),
  );
});
test("group keys preserve types, nulls and first-seen order with new summary indexes", () => {
  const input = splitOut([false, "1", 1, false, null, 1]);
  expect(
    aggregateItems(input, { metrics: [count], groupBy: (v) => v }),
  ).toEqual(
    splitOut([
      { group: false, rows: 2 },
      { group: "1", rows: 1 },
      { group: 1, rows: 2 },
      { group: null, rows: 1 },
    ]),
  );
  for (const bad of [{}, [], undefined])
    expect(() =>
      aggregateItems(input, { metrics: [count], groupBy: () => bad }),
    ).toThrow(ItemError);
});
test("reject numeric strings and overflow without leaking values", () => {
  expect(() => aggregateItems(splitOut(["5"]), { metrics })).toThrow(ItemError);
  const big = splitOut([Number.MAX_VALUE, Number.MAX_VALUE]);
  expect(() => aggregateItems(big, { metrics })).toThrow(ItemError);
  expect(aggregateItems(big, { metrics: [metrics[2]] })).toEqual(
    splitOut([{ average: Number.MAX_VALUE }]),
  );
});
