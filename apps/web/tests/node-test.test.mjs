import { expect, test } from "bun:test";
import { tile } from "../app/builder/graph";
import { nodeTestGraph } from "../app/builder/node-test";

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
