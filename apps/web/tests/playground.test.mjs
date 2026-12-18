import { expect, test } from "bun:test";
import {
  canConnect,
  example,
  serialize,
  tile,
  usedEdge,
  wire,
} from "../features/workflow-editor/utils/graph";

test("the playground sends named ports and settings without UI state", () => {
  const { nodes, edges } = example(false);
  const graph = serialize(nodes, edges);
  expect(graph).toEqual(serialize(example(true).nodes, edges));
  expect(graph.nodes[1]).toEqual({
    id: "check",
    kind: "condition",
    config: {
      field: "total",
      operator: "gte",
      value: "150",
      valueMode: "fixed",
    },
  });
  expect(graph.edges.map((e) => e.sourcePort)).toEqual(["out", "yes", "no"]);
  const result = {
    attempts: [{ nodeKey: "check", output: { no: { total: 0 } } }],
  };
  expect(usedEdge(result, edges[1])).toBe(false);
  expect(usedEdge(result, edges[2])).toBe(true);
});
test("connections allow branching and merges while rejecting cycles and occupied inputs", () => {
  const { nodes, edges } = example(false);
  nodes.push(tile("merge", "join", 0, 0), tile("output", "end", 0, 0));
  edges.push(wire("priority", "join"));
  const link = (from, to, port = "out") =>
    canConnect(nodes, edges, from, to, port);
  expect(link("standard", "join")).toBe(true);
  expect(link("priority", "join")).toBe(false);
  expect(link("join", "join")).toBe(false);
  expect(link("join", "check")).toBe(false);
  expect(link("order", "standard")).toBe(false);
  expect(link("end", "join")).toBe(false);
  expect(link("check", "end")).toBe(false);
  expect(link("check", "end", "yes")).toBe(true);
  expect(link("join", "order")).toBe(false);
  nodes.push(tile("merge", "second", 0, 0));
  edges.push(wire("join", "second"));
  expect(link("second", "join")).toBe(false);
});

test("expression mode and template survive graph serialization", () => {
  const { nodes, edges } = example(false);
  const config = nodes[1].data.config;
  config.valueMode = "expression";
  config.value = "{{ $json.threshold }}";
  expect(serialize(nodes, edges).nodes[1].config).toEqual({
    field: "total",
    operator: "gte",
    valueMode: "expression",
    value: "{{ $json.threshold }}",
  });
});
