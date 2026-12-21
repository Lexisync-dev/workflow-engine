import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import {
  defaultMetric,
  definitions,
  validateNode,
} from "@workflow/node-definitions";
import {
  handlers,
  previewHandlers,
  replayableKinds,
  retryableKinds,
} from "../../registry";

const node = (metrics, groupBy = "") => ({
  id: "summary",
  kind: "aggregate",
  config: { groupBy, metrics: JSON.stringify(metrics) },
});
const sum = {
  id: "b",
  field: "{{ $item.cost.amount }}",
  name: "total",
  operation: "sum",
};
test("Aggregate supports nested grouping, missing numeric fields and replay", () => {
  const input = splitOut([
    { team: { id: 2 }, cost: { amount: 5 } },
    { team: { id: 2 } },
    { team: { id: 3 }, cost: { amount: 1 } },
  ]);
  const ctx = {
    inputs: [{ value: input }],
    config: node([defaultMetric, sum], "team.id").config,
  };
  const expected = {
    out: splitOut([
      { group: 2, count: 2, total: 5 },
      { group: 3, count: 1, total: 1 },
    ]),
  };
  expect(handlers.aggregate(ctx)).toEqual(expected);
  expect(previewHandlers.aggregate(ctx)).toEqual(expected);
  expect(
    handlers.aggregate({ ...ctx, config: definitions.aggregate.defaults }),
  ).toEqual({ out: splitOut([{ count: 3 }]) });
  expect(retryableKinds.has("aggregate")).toBe(true);
  expect(replayableKinds).toContain("aggregate");
  expect(() =>
    handlers.aggregate({ ...ctx, inputs: [{ value: splitOut([{}]) }] }),
  ).toThrow();
});
test("draft structure, metric names, operations and references are validated", () => {
  for (const rules of [
    [],
    [sum, sum],
    [{ ...sum, operation: "bad" }],
    Array.from({ length: 9 }, (_, i) => ({ ...sum, id: String(i) })),
  ])
    expect(() => validateNode(node(rules), true)).toThrow();
  for (const bad of [
    node([sum], "constructor"),
    node([sum, { ...sum, id: "c" }]),
    node([{ ...sum, field: "" }]),
    node([{ ...sum, field: "{{ $node['x'].json }}" }]),
    ...["group", "__proto__", "prototype", "constructor", "", "has space"].map(
      (name) => node([{ ...sum, name }]),
    ),
  ]) {
    validateNode(bad, true);
    expect(() => validateNode(bad, false)).toThrow();
  }
});
