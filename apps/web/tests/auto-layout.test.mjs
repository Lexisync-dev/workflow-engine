import { expect, test } from "bun:test";
import { layoutWorkflow } from "../features/workflow-builder/canvas/auto-layout";
import {
  cleanDraft,
  fromDraft,
  serialize,
  tile,
  toDraft,
  wire,
} from "../features/workflow-builder/model/graph";
import { orderStarter } from "../features/workflow-builder/model/order-starter";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { shortcut } from "../features/workflow-builder/toolbar/shortcuts";

const positionMap = (nodes) =>
  Object.fromEntries(nodes.map((n) => [n.id, n.position]));
function checkLayout(nodes, edges) {
  const points = positionMap(nodes);
  for (const { source, target } of edges)
    expect(points[source].x).toBeLessThan(points[target].x);
  for (const [i, a] of nodes.entries()) {
    for (const b of nodes.slice(i + 1)) {
      const dx = Math.abs(a.position.x - b.position.x);
      const dy = Math.abs(a.position.y - b.position.y);
      expect(dx >= 204 || dy >= 88).toBe(true);
    }
  }
}

test("the order starter lays out from scrambled positions with forks and merges centered", () => {
  const draft = orderStarter();
  for (const node of draft.nodes) node.position = { x: 40, y: -5 };
  const nodes = layoutWorkflow(draft);
  checkLayout(nodes, draft.edges);
  const p = positionMap(nodes);
  expect(new Set(nodes.map((n) => n.position.x)).size).toBe(10);
  expect(p.order.y).toBe(p.receipt.y);
  expect(p.combine.y).toBe((p.free.y + p.ready.y) / 2);
  for (const [branch, yes, no] of [
    ["shipping", "free", "standard"],
    ["wrap", "gift", "plain"],
    ["review", "hold", "ready"],
  ]) {
    expect(p[yes].y).toBeLessThan(p[no].y);
    expect(p[branch].y).toBe((p[yes].y + p[no].y) / 2);
  }
  expect(layoutWorkflow({ ...draft, nodes })).toBe(nodes);
  expect(draft.nodes.every((n) => n.position.x === 40)).toBe(true);
  expect(serialize({ ...draft, nodes })).toEqual(serialize(draft));
});

test("the longest incoming path sets merge depth and leaves a lane for a bypass", () => {
  const draft = {
    nodes: [
      tile("merge", "join", 0, 0),
      tile("set", "work", 0, 0),
      tile("condition", "check", 0, 0),
    ],
    edges: [
      wire("check", "join", "no"),
      wire("check", "work", "yes"),
      wire("work", "join"),
    ],
  };
  const nodes = layoutWorkflow(draft);
  const p = positionMap(nodes);
  checkLayout(nodes, draft.edges);
  expect(p.check.y).toBe(p.join.y);
  expect(p.work.y).toBeLessThan(p.check.y);
  expect(p.check.y - p.work.y).toBeGreaterThan(44);
  expect(nodes).toHaveLength(3);
  const parallel = layoutWorkflow({
    nodes: draft.nodes.slice(0, 1).concat(draft.nodes[2]),
    edges: [wire("check", "join", "yes"), wire("check", "join", "no")],
  });
  expect(parallel).toHaveLength(2);
});

test("components with shared descendants and isolated nodes stay separate and respect measured sizes", () => {
  const nodes = ["a", "b", "c", "d", "e", "f", "g"].map((id) =>
    tile("set", id, 0, 0),
  );
  nodes[0].measured = { width: 360, height: 180 };
  const edges = [wire("a", "c"), wire("b", "c"), wire("d", "e")];
  const placed = layoutWorkflow({ nodes, edges });
  const p = positionMap(placed);
  checkLayout(placed, edges);
  expect(p.c.x - p.a.x).toBeGreaterThan(360);
  expect(p.b.y - p.a.y).toBeGreaterThan(180);
  expect(p.d.y).toBeGreaterThan(p.b.y);
  expect(p.f.y).toBeGreaterThan(p.d.y);
  expect(p.g.x).toBeGreaterThan(p.f.x);
});

test("auto-layout is a single reversible, persistable layout change with no extra undo entry", () => {
  const draft = orderStarter();
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  actions.selectAll();
  const originalEdges = getState().edges;
  expect(actions.autoLayout()).toBe(true);
  const result = getState();
  expect(result.dirty).toBe(true);
  expect(result.matchesCanvas).toBe(true);
  expect(result.nodes.every((node) => node.selected)).toBe(true);
  expect(result.edges).toBe(originalEdges);
  expect(fromDraft(toDraft(result))).toEqual(cleanDraft(result));
  actions.autoLayout();
  expect(getState()).toBe(result);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(draft);
  expect(getState()).toMatchObject({
    dirty: false,
    canUndo: false,
    matchesCanvas: true,
  });
  actions.redo();
  expect(cleanDraft(getState())).toEqual(cleanDraft(result));
});

test("cycles, missing endpoints and duplicate wires do not partially modify a draft", () => {
  const nodes = [tile("set", "a", 5, 20), tile("set", "b", 5, 20)];
  for (const edge of [wire("b", "a"), wire("a", "unknown"), wire("a", "b")]) {
    const { getState } = createBuilderStore({
      name: "Invalid",
      nodes,
      edges: [wire("a", "b"), edge],
    });
    const initial = getState();
    expect(initial.actions.autoLayout()).toBe(false);
    expect(getState()).toBe(initial);
  }
});

test("the node limit fits without overlaps and empty or single-node layouts stay unchanged", () => {
  const nodes = Array.from({ length: 40 }, (_, i) =>
    tile("set", String(i), 0, 0),
  );
  const edges = nodes.slice(1).map((n, i) => wire(nodes[i].id, n.id));
  checkLayout(layoutWorkflow({ nodes, edges }), edges);
  checkLayout(layoutWorkflow({ nodes, edges: [] }), []);
  for (const group of [[], nodes.slice(0, 1)])
    expect(layoutWorkflow({ nodes: group, edges: [] })).toBe(group);
});

test("Shift+A lays out the workflow independently of select all", () => {
  expect(shortcut({ key: "A", shiftKey: true })).toBe("autoLayout");
  expect(shortcut({ key: "a", ctrlKey: true })).toBe("selectAll");
  expect(shortcut({ key: "A", shiftKey: true, ctrlKey: true })).toBeUndefined();
  expect(
    shortcut({ key: "A", shiftKey: true, isComposing: true }),
  ).toBeUndefined();
});
