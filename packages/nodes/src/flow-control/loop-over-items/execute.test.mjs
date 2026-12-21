import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { executeLoop, previewHandlers } from "../../index";

const step = {
  id: "one",
  operation: "add",
  field: "amount",
  value: "{{ $item.tax }}",
};
const ctx = (steps) => ({
  inputs: [
    {
      value: splitOut([
        { amount: 4, tax: 3 },
        { amount: 7, tax: 2 },
      ]),
    },
  ],
  config: { batchSize: "1", steps: JSON.stringify(steps) },
});
test("Ordered loop steps see the updated item without mutating the input", async () => {
  const context = ctx([
    step,
    { id: "two", operation: "replace", field: "", value: "{{ $item.amount }}" },
  ]);
  expect(await previewHandlers.loopOverItems(context)).toEqual({
    out: splitOut([7, 9]),
  });
  expect(context.inputs[0].value.items[0].json.amount).toBe(4);
  for (const steps of [
    [],
    [step, step],
    [{ ...step, field: "__proto__" }],
    [{ ...step, operation: "httpRequest" }],
    [{ ...step, value: "{{ $item.missing }}" }],
    Array.from({ length: 9 }, (_, i) => ({ ...step, id: String(i) })),
  ])
    await expect(executeLoop(ctx(steps))).rejects.toThrow();
});
test("Abort stops the loop between batches", async () => {
  const controller = new AbortController();
  const writes = [];
  await expect(
    executeLoop(
      { ...ctx([step]), signal: controller.signal },
      {
        load: async () => [],
        save: async (row) => {
          writes.push(row.batch);
          controller.abort();
        },
      },
    ),
  ).rejects.toThrow();
  expect(writes).toEqual([1]);
});
