import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  centeredPosition,
  planDrop,
} from "../features/workflow-builder/canvas/palette-drop";
import { usePaletteDrag } from "../features/workflow-builder/canvas/usePaletteDrag";
import {
  cleanDraft,
  example,
  wire,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

function PaletteHarness({ host, graph, kind, calls, capture }) {
  const drag = usePaletteDrag(
    {
      host: { current: host },
      graph,
      setDragging: () => {},
      setGuides: () => {},
      placement: (_kind, position) => ({ position, guides: [] }),
      drop: (...args) => calls.push(args),
    },
    (type) => calls.push([type]),
  );
  capture(drag.handlers(kind));
  return null;
}

function setup(kind = "set") {
  const graph = example();
  const edge = { dataset: { dropEdge: graph.edges[2].id } };
  const calls = [];
  const pane = {
    closest: (selector) => (selector === ".react-flow" ? pane : null),
  };
  const path = {
    classList: { contains: () => false },
    closest: (selector) =>
      selector === ".react-flow__edge"
        ? { querySelector: () => edge }
        : pane.closest(selector),
  };
  const stroke = {
    classList: { contains: (key) => key === "react-flow__edge-path" },
    closest: () => ({
      querySelector: () => ({ dataset: { dropEdge: graph.edges[1].id } }),
    }),
  };
  const host = {
    contains: () => true,
    ownerDocument: {
      elementsFromPoint: (x) =>
        x < 0 ? [] : x === 201 ? [path, stroke] : x === 200 ? [path] : [pane],
    },
  };
  let handlers;
  renderToStaticMarkup(
    createElement(PaletteHarness, {
      host,
      graph,
      kind,
      calls,
      capture: (value) => {
        handlers = value;
      },
    }),
  );
  const event = (x) => ({
    pointerId: 4,
    clientX: x,
    clientY: 50,
    button: 0,
    isPrimary: true,
    currentTarget: { setPointerCapture: () => {} },
  });
  handlers.onPointerDown(event(10));
  return { handlers, event, calls, graph };
}

test("palette still supports click and keyboard insertion without drag", () => {
  const { handlers, event, calls } = setup();
  handlers.onPointerMove(event(13));
  handlers.onPointerUp(event(13));
  handlers.onClick({ detail: 1 });
  expect(calls).toEqual([["set"]]);
  handlers.onClick({ detail: 0 });
  expect(calls).toHaveLength(2);
});

test("canvas drop uses release coordinates exactly once and restores the click path", () => {
  const { handlers, event, calls } = setup("output");
  handlers.onPointerMove(event(200));
  handlers.onPointerUp(event(350));
  handlers.onClick({ detail: 1 });
  expect(calls).toEqual([["output", { x: 350, y: 50 }, { type: "canvas" }]]);
  expect(centeredPosition({ x: -35, y: 75 })).toEqual({ x: -137, y: 31 });
  handlers.onPointerDown(event(10));
  handlers.onPointerUp(event(10));
  handlers.onClick({ detail: 1 });
  expect(calls).toHaveLength(2);
});

test("cancel, lost capture and release outside the canvas leave the graph alone", () => {
  for (const cancel of [
    "onPointerCancel",
    "onLostPointerCapture",
    "onPointerUp",
  ]) {
    const { handlers, event, calls } = setup();
    handlers.onPointerMove(event(100));
    handlers[cancel](event(-1));
    handlers.onPointerUp(event(200));
    handlers.onClick({ detail: 1 });
    expect(calls).toHaveLength(0);
  }
});

test("drop onto a branch routes through the undoable edge insertion action", () => {
  const { handlers, event, calls, graph } = setup("math");
  handlers.onPointerMove(event(200));
  handlers.onPointerUp(event(200));
  const [kind, , plan] = calls[0];
  expect(plan).toEqual({
    type: "insert",
    edgeId: graph.edges[2].id,
    port: "out",
  });
  const { getState } = createBuilderStore(graph);
  const { actions } = getState();
  expect(actions.insertOnEdge(plan.edgeId, kind, plan.port)).toBe(true);
  const id = getState().selected;
  expect(getState().edges.slice(2)).toEqual([
    wire("check", id, "no"),
    wire(id, "standard"),
  ]);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(graph);
});

test("condition drop waits for an explicit branch choice", () => {
  const { handlers, event, calls, graph } = setup("condition");
  handlers.onPointerMove(event(200));
  handlers.onPointerUp(event(200));
  expect(calls[0][2]).toEqual({ type: "choose", edgeId: graph.edges[2].id });
  expect(graph).toEqual(example());
});

test("manual and terminal nodes, missing edges and capacity violations cannot split a connection", () => {
  const graph = example();
  const id = graph.edges[0].id;
  for (const kind of ["manual", "output"])
    expect(planDrop(graph, kind, id).type).toBe("blocked");
  expect(planDrop(graph, "manual").type).toBe("blocked");
  expect(planDrop({ nodes: [], edges: [] }, "manual").type).toBe("canvas");
  expect(planDrop(graph, "merge", "missing").type).toBe("blocked");
  expect(
    planDrop({ ...graph, nodes: Array(40).fill(graph.nodes[0]) }, "set").type,
  ).toBe("blocked");
  expect(
    planDrop({ ...graph, edges: Array(80).fill(graph.edges[0]) }, "set", id)
      .type,
  ).toBe("blocked");
});

test("the visible stroke takes priority over a nearby wide drop area", () => {
  const { handlers, event, calls, graph } = setup();
  handlers.onPointerMove(event(201));
  handlers.onPointerUp(event(201));
  expect(calls[0][2].edgeId).toBe(graph.edges[1].id);
});
