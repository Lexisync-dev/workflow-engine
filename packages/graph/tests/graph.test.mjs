import { expect, test } from "bun:test";
import {
  canLinkChain,
  chainEdges,
  DirectedGraph,
  GraphError,
  orderChain,
} from "../src/index.ts";

const edge = (source, target) => ({ source, target });
const fork = new DirectedGraph(
  ["start", "left", "right", "join", "end"],
  [
    edge("start", "left"),
    edge("start", "right"),
    edge("left", "join"),
    edge("right", "join"),
    edge("join", "end"),
  ],
);

test("roots, leaves and direct dependencies", () => {
  expect(fork.roots()).toEqual(["start"]);
  expect(fork.leaves()).toEqual(["end"]);
  expect(fork.successors("start")).toEqual(["left", "right"]);
  expect(fork.predecessors("join")).toEqual(["left", "right"]);
  expect(fork.hasPath("left", "right")).toBe(false);
  expect(fork.hasPath("start", "end")).toBe(true);
  expect(fork.wouldCreateCycle("end", "start")).toBe(true);
  expect(fork.wouldCreateCycle("left", "right")).toBe(false);
});

test("traversal visits a shared descendant once in stable order", () => {
  expect(fork.bfs("start")).toEqual(["start", "left", "right", "join", "end"]);
  expect(fork.dfs("start")).toEqual(["start", "left", "join", "end", "right"]);
  expect(fork.ancestors("join")).toEqual(["left", "right", "start"]);
  expect(fork.descendants("left")).toEqual(["join", "end"]);
});

test("topological order respects dependencies and layers cannot mutate the plan", () => {
  const expected = [["start"], ["left", "right"], ["join"], ["end"]];
  expect(fork.executionLayers()).toEqual(expected);
  fork.executionLayers()[1].pop();
  expect(fork.topologicalSort()).toEqual(expected.flat());
  expect(fork.findCycle()).toBeNull();
  expect(fork.linearOrder()).toBeNull();
});

test("joins wait for all parents, running and failed steps are not scheduled again", () => {
  expect(fork.readyNodes(new Set())).toEqual(["start"]);
  expect(fork.readyNodes(new Set(["start"]), new Set(["left"]))).toEqual([
    "right",
  ]);
  const done = new Set(["start", "left"]);
  expect(fork.readyNodes(done, new Set(["right"]))).toEqual([]);
  done.add("right");
  expect(fork.readyNodes(done)).toEqual(["join"]);
  expect(fork.readyNodes(new Set(fork.topologicalSort()))).toEqual([]);
  expect(() => fork.readyNodes(new Set(["missing"]))).toThrow("UNKNOWN_NODE");
});

test("multiple roots and isolated nodes can progress independently", () => {
  const g = new DirectedGraph(
    ["x", "a", "b", "c"],
    [edge("a", "b"), edge("b", "c")],
  );
  expect(g.executionLayers()).toEqual([["x", "a"], ["b"], ["c"]]);
  expect(g.readyNodes(new Set(["a"]), new Set(["x"]))).toEqual(["b"]);
  expect(g.linearOrder()).toBeNull();
});

test("cycle reports contain a closed path, excluding blocked downstream nodes", () => {
  const g = new DirectedGraph(
    ["tail", "a", "b", "c"],
    [edge("a", "b"), edge("b", "c"), edge("c", "a"), edge("a", "tail")],
  );
  expect(g.findCycle()).toEqual(["a", "b", "c", "a"]);
  expect(g.bfs("a")).toEqual(["a", "b", "tail", "c"]);
  expect(() => g.executionLayers()).toThrow(GraphError);
  expect(() => g.readyNodes(new Set())).toThrow("CYCLE");
  const loop = new DirectedGraph(["a"], [edge("a", "a")]);
  expect(loop.findCycle()).toEqual(["a", "a"]);
});

test("reject invalid identifiers, missing endpoints and duplicate wires", () => {
  expect(() => new DirectedGraph([" "], [])).toThrow("INVALID_NODE");
  expect(() => new DirectedGraph(["a", "a"], [])).toThrow("DUPLICATE_NODE");
  expect(() => new DirectedGraph(["a"], [edge("a", "b")])).toThrow(
    "UNKNOWN_NODE",
  );
  expect(
    () =>
      new DirectedGraph(
        ["a", "b"],
        [edge("a", "b"), { ...edge("a", "b"), targetPort: "in" }],
      ),
  ).toThrow("DUPLICATE_EDGE");
  expect(() => fork.ancestors("oops")).toThrow("UNKNOWN_NODE");
});

test("multiple ports between two nodes form a single scheduling dependency", () => {
  const graph = new DirectedGraph(
    ["a", "b"],
    [edge("a", "b"), { ...edge("a", "b"), targetPort: "other" }],
  );
  expect(graph.predecessors("b")).toEqual(["a"]);
  expect(graph.executionLayers()).toEqual([["a"], ["b"]]);
  expect(graph.linearOrder()).toBeNull();
});

test("linear helpers preserve node payloads and reject malformed chains", () => {
  const nodes = [
    { id: "B", value: 1 },
    { id: "A", value: 2 },
  ];
  expect(orderChain(nodes, chainEdges(["A", "B"]))).toEqual([
    nodes[1],
    nodes[0],
  ]);
  expect(orderChain(nodes, [edge("A", "bad")])).toBeNull();
  expect(orderChain([nodes[0], nodes[0]], [])).toBeNull();
  expect(orderChain([], [])).toEqual([]);
  expect(orderChain([nodes[0]], [])).toEqual([nodes[0]]);
  const edges = chainEdges(["A", "B", "C"]);
  expect(canLinkChain(edges, "C", "A")).toBe(false);
  expect(canLinkChain(edges, "C", "D")).toBe(true);
  expect(canLinkChain(edges, "D", "B")).toBe(false);
});

test("deep chains are iterative and independent of subsequent input mutations", () => {
  const ids = Array.from({ length: 15000 }, (_, i) => String(i));
  const edges = chainEdges(ids);
  const graph = new DirectedGraph(ids, edges);
  edges.length = 0;
  expect(graph.dfs("0")).toEqual(ids);
  expect(graph.linearOrder()).toEqual(ids);
});
