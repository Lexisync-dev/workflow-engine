import { expect, test } from "bun:test";
import { ReactFlowProvider } from "@xyflow/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ExecutionEdge } from "../features/workflow-builder/canvas/ExecutionEdge";
import {
  insertChoices,
  splitEdge,
} from "../features/workflow-builder/canvas/edge-insertion";
import {
  cleanDraft,
  example,
  fromDraft,
  selectedGroup,
  tile,
  toDraft,
  wire,
} from "../features/workflow-builder/model/graph";
import { orderStarter } from "../features/workflow-builder/model/order-starter";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

test("splitting a branch preserves both ports and opens space in a single undoable edit", () => {
  const draft = example();
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  expect(actions.insertOnEdge(draft.edges[2].id, "condition", "yes")).toBe(
    true,
  );
  const state = getState();
  const id = state.selected;
  expect(selectedGroup(state).nodes.map((n) => n.id)).toEqual([id]);
  expect(state.edges).toEqual([
    ...draft.edges.slice(0, 2),
    wire("check", id, "no"),
    wire(id, "standard", "yes"),
  ]);
  expect(state.nodes.at(-1).position.x).toBe(508);
  expect(state.nodes[3].position.x).toBe(762);
  expect(validateCanvas(state.nodes, state.edges).issues).toEqual([]);
  expect(state.matchesCanvas).toBe(false);
  expect(fromDraft(toDraft(state))).toEqual(cleanDraft(state));
  actions.undo();
  expect(cleanDraft(getState())).toEqual(draft);
  expect(getState()).toMatchObject({
    dirty: false,
    selected: "check",
    canUndo: false,
  });
  actions.redo();
  expect(cleanDraft(getState())).toEqual(cleanDraft(state));
});

test("every insert choice works on an existing merge and keeps its other inputs in order", () => {
  const draft = orderStarter();
  const merge = draft.nodes.find((n) => n.data.kind === "merge");
  const index = draft.edges.findIndex((e) => e.target === merge.id);
  const edge = draft.edges[index];
  expect(insertChoices.map((c) => c.port)).toContain("no");
  for (const { kind, port } of insertChoices) {
    const next = splitEdge(draft, edge.id, kind, port, "new");
    expect(next.edges[index + 1]).toEqual(wire("new", merge.id, port));
    expect(next.edges.slice(index + 2)).toEqual(draft.edges.slice(index + 1));
    if (kind === "join") {
      expect(next.edges[index].targetHandle).toBe("left");
      const pending = validateCanvas(next.nodes, next.edges);
      expect(pending.canSave).toBe(true);
      expect(pending.byNode.get("new")).toEqual(["Connect the Right input."]);
      next.edges.push(wire(edge.source, "new", edge.sourceHandle, "right"));
    }
    if (kind === "httpRequest") {
      const pending = validateCanvas(next.nodes, next.edges);
      expect(pending.canSave).toBe(true);
      expect(pending.byNode.get("new")).toEqual([
        "Choose an approved endpoint.",
      ]);
      next.nodes.find((n) => n.id === "new").data.config.url =
        "https://api.example.test/orders";
    }
    expect(validateCanvas(next.nodes, next.edges).issues).toEqual([]);
  }
  expect(draft).toEqual(orderStarter());
});

test("missing connections, invalid continuations and capacity limits leave history untouched", () => {
  const draft = example();
  const { getState } = createBuilderStore(draft);
  const state = getState();
  const id = draft.edges[0].id;
  for (const [edge, kind, port] of [
    ["missing", "set", "out"],
    [id, "manual", "out"],
    [id, "output", "out"],
    [id, "condition", "out"],
  ]) {
    expect(state.actions.insertOnEdge(edge, kind, port)).toBe(false);
    expect(getState()).toBe(state);
  }
  const full = example();
  while (full.nodes.length < 40)
    full.nodes.push(tile("set", `s${full.nodes.length}`, 0, 0));
  expect(splitEdge(full, id, "math", "out", "extra")).toBeUndefined();
  const many = example();
  const merges = Array.from({ length: 13 }, (_, i) =>
    tile("merge", `join${i}`, 0, 0),
  );
  many.nodes.push(...merges);
  for (const [i, n] of merges.entries())
    for (const m of merges.slice(i + 1))
      if (many.edges.length < 80) many.edges.push(wire(n.id, m.id));
  expect(splitEdge(many, id, "math", "out", "extra")).toBeUndefined();
});

test("deleting a connection leaves the node selection intact and updates live validation", () => {
  const draft = example();
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  actions.selectAll();
  actions.deleteEdge(draft.edges[1].id);
  const state = getState();
  expect(selectedGroup(state).nodes).toHaveLength(4);
  expect(state.edges).toEqual([draft.edges[0], draft.edges[2]]);
  expect(validateCanvas(state.nodes, state.edges).byNode.has("priority")).toBe(
    true,
  );
  actions.undo();
  expect(cleanDraft(getState())).toEqual(draft);
});

test("canvas paste anchors a copied group at the chosen graph coordinates", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.selectAll();
  actions.cut();
  expect(actions.paste({ x: -640, y: 1040 })).toBe(true);
  const { nodes, edges } = getState();
  expect(nodes[0].position).toEqual({ x: -640, y: 1144 });
  expect(nodes[2].position).toEqual({ x: -112, y: 1040 });
  expect(validateCanvas(nodes, edges).valid).toBe(true);
});

test("an execution edge exposes its insertion control without losing the live signal", () => {
  const markup = renderToStaticMarkup(
    createElement(
      ReactFlowProvider,
      null,
      createElement(
        "svg",
        null,
        createElement(ExecutionEdge, {
          id: "wire",
          sourceX: 0,
          sourceY: 0,
          targetX: 400,
          targetY: 0,
          data: { status: "running", onInsert: () => {} },
        }),
      ),
    ),
  );
  expect(markup).toContain('aria-label="Insert node on connection"');
  expect(markup).toContain('data-route="running"');
});
