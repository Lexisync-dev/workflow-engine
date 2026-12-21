import { expect, test } from "bun:test";
import { loopBatches, loopItems, splitOut } from "../src";

test("Loop skips the saved prefix and preserves source indexes across a short final batch", () => {
  const input = splitOut([10, 20, 30]);
  input.items.reverse();
  const calls: number[] = [];
  const options = {
    batchSize: 2,
    apply: ({ index }: { index: number }, batch: number) => {
      calls.push(index);
      return batch;
    },
  };
  const first = loopBatches(input, options).next();
  if (first.done) throw new Error("Expected a batch");
  expect(calls).toEqual([2, 1]);
  const resumed = loopBatches(input, options, [first.value]);
  expect(resumed.next().value).toEqual({
    batch: 2,
    items: [{ index: 0, json: 2 }],
  });
  expect(resumed.next()).toEqual({
    done: true,
    value: { count: 3, items: [...first.value.items, { index: 0, json: 2 }] },
  });
  expect(calls).toEqual([2, 1, 0]);
  for (const bad of [
    { ...first.value, batch: 2 },
    { batch: 1, items: [] },
    { batch: 1, items: first.value.items.slice().reverse() },
  ])
    expect(() => loopBatches(input, options, [bad]).next()).toThrow();
  expect(loopItems(splitOut([]), options)).toEqual({ count: 0, items: [] });
});
test("Loop limits the combined UTF-8 result across batches", () => {
  const input = splitOut([1, 2]);
  const apply = () => "🍏".repeat(40000);
  for (const batchSize of [0, 1.5, 1001])
    expect(() => loopItems(input, { batchSize, apply })).toThrow("batch size");
  const batches = loopBatches(input, { batchSize: 1, apply });
  expect(batches.next().done).toBe(false);
  expect(() => batches.next()).toThrow("256 KiB");
});
