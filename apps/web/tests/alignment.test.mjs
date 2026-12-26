import { expect, test } from "bun:test";
import { NodeChangeset, ReactFlowProvider } from "@xyflow/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AlignmentGuides } from "../features/workflow-builder/canvas/AlignmentControls";
import {
  arrangeSelection,
  snapDrag,
  snapNodes,
} from "../features/workflow-builder/canvas/alignment";
import { palettePlacement } from "../features/workflow-builder/canvas/palette-drop";
import {
  cleanDraft,
  example,
  tile,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

const node = (id, x, y) => ({ ...tile("set", id, x, y), selected: true });
const positions = (nodes) => nodes.map((n) => n.position);

test("snap range is six screen pixels across zoom levels and uses the nearest peer per axis", () => {
  const peers = [
    node("left", -10, 400),
    node("right", 2, 600),
    node("bottom", 700, 300),
  ];
  const moving = [node("drag", 0, 312)];
  expect(snapNodes(moving, peers, 0.5)).toEqual({
    offset: { x: 2, y: -12 },
    guides: [
      { axis: "x", at: 104, start: 312, end: 688 },
      { axis: "y", at: 344, start: 0, end: 904 },
    ],
  });
  expect(snapNodes(moving, peers, 2).offset).toEqual({ x: 2, y: 0 });
  expect(snapNodes(moving, peers, 0).guides).toEqual([]);
  expect(snapNodes(moving, [], 1).guides).toEqual([]);
});

test("different tile sizes align their edges when centers are outside the threshold", () => {
  const wide = {
    ...node("wide", 100, 400),
    measured: { width: 260, height: 88 },
  };
  const snap = snapNodes([node("drag", 153, 0)], [wide], 1);
  expect(snap.offset.x).toBe(3);
  expect(snap.guides[0].at).toBe(360);
});

test("group snapping translates every moving node together without targeting its own members", () => {
  const nodes = [
    node("a", 3, 5),
    node("b", 313, 210),
    node("c", 310, 500),
    node("d", 600, 10),
  ];
  const { nodes: moved, guides } = snapDrag(nodes, new Set(["a", "b"]), 1);
  expect(positions(moved)).toEqual([
    { x: 0, y: 10 },
    { x: 310, y: 215 },
    { x: 310, y: 500 },
    { x: 600, y: 10 },
  ]);
  expect(guides).toHaveLength(2);
  expect(moved[2]).toBe(nodes[2]);
  expect(snapDrag(nodes, new Set(nodes.map((n) => n.id)), 1).guides).toEqual(
    [],
  );
});

test("drag release commits the snapped layout once, hides guides and preserves execution state", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  const move = (dragging, x, zoom = 1) =>
    actions.onNodesChange(
      new NodeChangeset([
        { type: "position", id: "check", position: { x, y: 270 }, dragging },
      ]),
      zoom,
    );
  move(true, 525);
  expect(getState().nodes[1].position.x).toBe(528);
  expect(getState().guides).toHaveLength(1);
  expect(cleanDraft(getState())).not.toHaveProperty("guides");
  move(false, 525);
  expect(getState().nodes[1].position.x).toBe(528);
  expect(getState().guides).toEqual([]);
  expect(getState().matchesCanvas).toBe(true);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(example());
  expect(getState().canUndo).toBe(false);
  actions.redo();
  expect(getState().nodes[1].position.x).toBe(528);
  move(false, 527);
  expect(getState().nodes[1].position.x).toBe(527);
});

test("magnet toggle and temporary bypass allow precise positioning without changing history", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.toggleSnapping();
  expect(getState()).toMatchObject({
    dirty: false,
    canUndo: false,
    snapping: false,
  });
  const drag = (x, zoom) =>
    actions.onNodesChange(
      new NodeChangeset([
        {
          type: "position",
          id: "check",
          position: { x, y: 200 },
          dragging: true,
        },
      ]),
      zoom,
    );
  drag(525, 1);
  expect(getState().nodes[1].position.x).toBe(525);
  actions.toggleSnapping();
  drag(526, 0);
  expect(getState().nodes[1].position.x).toBe(526);
  expect(getState().guides).toEqual([]);
  drag(526, 1);
  expect(getState().nodes[1].position.x).toBe(528);
});

test("distribution keeps outer anchors, node order and the other axis intact", () => {
  const nodes = [
    node("b", 310, 400),
    node("a", -100, 0),
    node("c", 600, 500),
    tile("set", "unselected", 900, 10),
  ];
  const horizontal = arrangeSelection(nodes, "horizontal");
  expect(positions(horizontal)).toEqual([
    { x: 250, y: 400 },
    { x: -100, y: 0 },
    { x: 600, y: 500 },
    { x: 900, y: 10 },
  ]);
  expect(horizontal[3]).toBe(nodes[3]);
  expect(arrangeSelection(horizontal, "horizontal")).toBe(horizontal);
  expect(arrangeSelection(nodes, "vertical")[0].position).toEqual({
    x: 310,
    y: 250,
  });
  const pair = nodes.slice(0, 2);
  expect(arrangeSelection(pair, "vertical")).toBe(pair);
});

test("row and column commands separate overlapping tiles and undo as one layout change", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.selectAll();
  actions.arrange("row");
  const row = getState();
  expect(positions(row.nodes).map((p) => p.x)).toEqual([0, 254, 508, 762]);
  expect(positions(row.nodes).every((p) => p.y === 104)).toBe(true);
  expect(row.edges).toEqual(example().edges);
  expect(row.matchesCanvas).toBe(true);
  actions.arrange("row");
  expect(getState()).toBe(row);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(example());
  expect(getState().dirty).toBe(false);
  actions.arrange("column");
  expect(
    positions(getState().nodes)
      .map((p) => p.y)
      .sort((a, b) => a - b),
  ).toEqual([0, 128, 256, 384]);
  expect(positions(getState().nodes).every((p) => p.x === 264)).toBe(true);
});

test("palette preview uses flow coordinates and drops the horizontal guide after collision avoidance", () => {
  const fixed = [node("origin", 0, 0)];
  expect(palettePlacement(fixed, "set", { x: 400, y: 49 }, 1).position).toEqual(
    { x: 298, y: 0 },
  );
  expect(palettePlacement(fixed, "set", { x: 400, y: 49 }, 0).position).toEqual(
    { x: 298, y: 5 },
  );
  const collision = palettePlacement(fixed, "math", { x: 103, y: 45 }, 1);
  expect(collision.position).toEqual({ x: 0, y: 128 });
  expect(collision.guides.map((g) => g.axis)).toEqual(["x"]);
});

test("guides render transiently and clear when snapping is switched off", () => {
  const store = createBuilderStore(example());
  const render = () =>
    renderToStaticMarkup(
      createElement(
        ReactFlowProvider,
        null,
        createElement(
          BuilderStoreContext.Provider,
          { value: { ...store, getInitialState: store.getState } },
          createElement(AlignmentGuides),
        ),
      ),
    );
  const { actions } = store.getState();
  expect(render()).not.toContain("dashed");
  actions.setGuides([{ axis: "y", at: 44, start: 0, end: 400 }]);
  expect(render()).toContain("1px dashed");
  actions.toggleSnapping();
  expect(render()).not.toContain("dashed");
});
