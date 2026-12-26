import { expect, test } from "bun:test";
import { EdgeChangeset, NodeChangeset } from "@xyflow/react";
import {
  cleanDraft,
  example,
  tile,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { shortcut } from "../features/workflow-builder/toolbar/shortcuts";

test("undo restores a removed node and all its wires together, retaining panel state", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  actions.removeSelected();
  expect(store.getState().edges).toHaveLength(0);
  actions.setView("metrics");
  actions.undo();
  expect(cleanDraft(store.getState())).toEqual(example());
  expect(store.getState()).toMatchObject({
    selected: "check",
    dirty: false,
    view: "metrics",
    canUndo: false,
    canRedo: true,
  });
  actions.redo();
  expect(store.getState()).toMatchObject({
    edges: [],
    dirty: true,
    selected: "",
    canUndo: true,
    canRedo: false,
  });
});

test("a saved revision remains clean only at its own point in undo and redo", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  actions.rename("M");
  actions.rename("My workflow");
  actions.markSaved("My workflow");
  actions.undo();
  expect(store.getState()).toMatchObject({ name: example().name, dirty: true });
  actions.redo();
  expect(store.getState()).toMatchObject({ name: "My workflow", dirty: false });
  actions.undo();
  actions.rename("Branch");
  expect(store.getState()).toMatchObject({ dirty: true, canRedo: false });
  actions.redo();
  expect(store.getState().name).toBe("Branch");
});

test("drag events form one step per gesture, preserve badges and ignore selection changes", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  const move = (x, dragging) =>
    actions.onNodesChange(
      new NodeChangeset([
        { id: "check", type: "position", position: { x, y: 0 }, dragging },
      ]),
    );
  actions.onNodesChange(
    new NodeChangeset([{ id: "check", type: "select", selected: true }]),
  );
  expect(store.getState().canUndo).toBe(false);
  move(10, true);
  move(20, true);
  move(20, false);
  move(30, true);
  move(40, false);
  actions.undo();
  expect(store.getState().nodes[1].position.x).toBe(20);
  actions.undo();
  expect(store.getState()).toMatchObject({
    dirty: false,
    canUndo: false,
    matchesCanvas: true,
  });
  actions.redo();
  expect(store.getState().nodes[1].position.x).toBe(20);
});

test("inspector typing is grouped by field and breaks at blur", () => {
  const store = createBuilderStore(example());
  const { actions, nodes } = store.getState();
  const data = nodes[1].data;
  actions.updateSelected({ ...data, label: "A" });
  actions.updateSelected({ ...data, label: "AB" });
  actions.finishEdit();
  actions.updateSelected({ ...data, label: "ABC" });
  actions.undo();
  expect(store.getState().nodes[1].data.label).toBe("AB");
  actions.undo();
  expect(cleanDraft(store.getState())).toEqual(example());
});

test("clipboard is per workspace, preserves copied config, and paste uses fresh IDs without wires", () => {
  const store = createBuilderStore(example());
  const { actions, nodes } = store.getState();
  actions.copy();
  expect(createBuilderStore(example()).getState().actions.paste()).toBe(false);
  expect(store.getState().canUndo).toBe(false);
  actions.updateSelected({ ...nodes[1].data, label: "Changed" });
  expect(actions.paste()).toBe(true);
  const pasted = store.getState().nodes.at(-1);
  expect(pasted.data.label).toBe("Check total copy");
  expect(pasted.data.config).not.toBe(nodes[1].data.config);
  expect(store.getState().edges).toHaveLength(3);
  actions.undo();
  actions.redo();
  expect(store.getState().selected).toBe(pasted.id);
  actions.paste();
  expect(store.getState().selected).not.toBe(pasted.id);
  expect(cleanDraft(store.getState())).not.toHaveProperty("clipboard");
});

test("cut is reversible and the single trigger and node limits apply to every paste", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.select("trigger");
  actions.copy();
  expect(actions.paste()).toBe(false);
  actions.cut();
  expect(getState().edges).toHaveLength(2);
  actions.undo();
  expect(getState().edges).toHaveLength(3);
  actions.select("standard");
  actions.copy();
  for (let i = 4; i < 40; i++)
    actions.addNode(tile("output", String(i), 0, i * 100));
  expect(actions.paste()).toBe(false);
  expect(actions.duplicate("standard")).toBe(false);
  expect(getState().nodes).toHaveLength(40);
});

test("connection changes are undoable and history is bounded", () => {
  const { getState } = createBuilderStore(example());
  const { actions, edges } = getState();
  actions.onEdgesChange(
    new EdgeChangeset([{ type: "select", id: edges[0].id, selected: true }]),
  );
  actions.select("");
  actions.removeSelected();
  expect(getState().edges).toHaveLength(2);
  actions.undo();
  expect(getState().edges).toEqual(edges);
  for (let i = 0; i < 85; i++) {
    actions.rename(String(i));
    actions.finishEdit();
  }
  for (let i = 0; i < 90; i++) actions.undo();
  expect(getState().name).toBe("4");
});

test("keyboard mappings include macOS and skip IME, Alt and consumed events", () => {
  expect(shortcut({ key: "z", ctrlKey: true })).toBe("undo");
  expect(shortcut({ key: "Z", metaKey: true, shiftKey: true })).toBe("redo");
  expect(shortcut({ key: "y", ctrlKey: true })).toBe("redo");
  for (const [key, action] of Object.entries({
    c: "copy",
    v: "paste",
    x: "cut",
    d: "duplicate",
    s: "save",
  })) {
    expect(shortcut({ key, metaKey: true })).toBe(action);
    expect(shortcut({ key })).toBeUndefined();
  }
  for (const prop of ["isComposing", "defaultPrevented", "altKey"])
    expect(shortcut({ key: "x", ctrlKey: true, [prop]: true })).toBeUndefined();
});

test("reverting grouped typing leaves no empty step or false unsaved changes", () => {
  const { getState } = createBuilderStore(example());
  const { actions, name, nodes } = getState();
  actions.rename("Temporary");
  actions.rename(name);
  expect(getState()).toMatchObject({ dirty: false, canUndo: false });
  actions.rename("Keep this");
  actions.markSaved("Keep this");
  const data = nodes[1].data;
  actions.updateSelected({ ...data, config: { ...data.config, value: "123" } });
  actions.updateSelected({ ...data, config: { ...data.config } });
  expect(getState()).toMatchObject({ dirty: false, canUndo: true });
  actions.undo();
  expect(getState().name).toBe(name);
});

test("dragging back to the starting position does not create an undo step", () => {
  const { getState } = createBuilderStore(example());
  const { actions, nodes } = getState();
  for (const [position, dragging] of [
    [{ x: 70, y: 20 }, true],
    [nodes[1].position, false],
  ]) {
    actions.onNodesChange(
      new NodeChangeset([
        { id: "check", type: "position", position, dragging },
      ]),
    );
  }
  expect(getState()).toMatchObject({
    dirty: false,
    canUndo: false,
    matchesCanvas: true,
  });
});
