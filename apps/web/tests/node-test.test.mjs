import { expect, test } from "bun:test";
import {
  nodeTestGraph,
  testThroughGraph,
} from "../features/workflow-builder/inspector/node-test";
import { tile } from "../features/workflow-builder/model/graph";
import { orderStarter } from "../features/workflow-builder/model/order-starter";

test("isolated tests contain only the selected node and a synthetic input", () => {
  const node = tile("math", "sample", 0, 0);
  const graph = nodeTestGraph(node, { total: 3 });
  expect(graph.nodes.map((n) => n.kind)).toEqual(["manual", "math"]);
  expect(graph.nodes[0].config.json).toBe('{"total":3}');
  expect(graph.edges[0]).toMatchObject({ source: "fixture", target: "sample" });
});
test("isolated test rejects external operations, waits, named inputs and invalid fixtures", () => {
  for (const kind of [
    "httpRequest",
    "webhook",
    "join",
    "wait",
    "schedule",
    "respondToWebhook",
  ])
    expect(() => nodeTestGraph(tile(kind, "test", 0, 0), {})).toThrow();
  expect(() => nodeTestGraph(tile("math", "test", 0, 0), [])).toThrow();
});

test("testing through a condition computes its dependencies without running downstream or sibling steps", () => {
  const draft = orderStarter();
  const original = draft.nodes[0].data.config.json;
  const graph = testThroughGraph(
    "shipping",
    draft,
    '{"unitCents":5,"quantity":4}',
  );
  expect(graph.nodes.map((n) => n.id)).toEqual([
    "order",
    "price",
    "subtotal",
    "shipping",
  ]);
  expect(graph.edges).toHaveLength(3);
  expect(graph.nodes[0].config.json).toContain('"quantity":4');
  expect(draft.nodes[0].data.config.json).toBe(original);
});
test("testing previous steps cannot execute HTTP or waiting nodes", () => {
  for (const kind of ["httpRequest", "wait"]) {
    const draft = orderStarter();
    draft.nodes[1] = tile(kind, "price", 0, 0);
    expect(() => testThroughGraph("shipping", draft, "{}")).toThrow(
      "local preview",
    );
  }
});
test("pinned path excludes upstream HTTP side effects and rejects joins", async () => {
  const { pinnedPath } = await import(
    "../features/workflow-builder/inspector/node-test"
  );
  const { tile, wire } = await import(
    "../features/workflow-builder/model/graph"
  );
  const nodes = [
    tile("httpRequest", "fetch", 0, 0),
    tile("set", "update", 1, 0),
    tile("output", "end", 2, 0),
  ];
  const edges = [wire("fetch", "update"), wire("update", "end")];
  const graph = pinnedPath("end", { nodes, edges }, "fetch", { total: 12 });
  expect(graph.nodes.map((n) => n.kind)).toEqual(["manual", "set", "output"]);
  expect(nodes[0].data.kind).toBe("httpRequest");
  expect(() =>
    pinnedPath(
      "end",
      { nodes, edges: [...edges, wire("fetch", "end")] },
      "fetch",
      {},
    ),
  ).toThrow();
});

import { applyFixture } from "../features/workflow-builder/expressions/expression-preview";

test("mock output replaces only the chosen pin and rejects stale ports", () => {
  const a = applyFixture({ source: "sample" }, "n", "{}", '{"out":{"x":1}}', [
    "out",
  ]);
  const b = applyFixture(a, "n", "{}", '{"out":{"x":2}}', ["out"]);
  expect(b.pinned.outputs.get("n")).toEqual({ x: 2 });
  expect(a.pinned.outputs.get("n")).toEqual({ x: 1 });
  expect(() => applyFixture(a, "n", "{}", '{"old":{}}', ["out"])).toThrow();
});
