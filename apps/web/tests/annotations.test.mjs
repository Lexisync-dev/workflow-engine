import { expect, test } from "bun:test";
import { NodeChangeset } from "@xyflow/react";
import {
  annotationRect,
  canvasBounds,
  placeNote,
} from "../features/workflow-builder/canvas/annotations";
import {
  cleanDraft,
  example,
  fromDraft,
  restore,
  serialize,
  toDraft,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

test("notes keep plain text, color and geometry across browser and server drafts but stay out of execution", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.addNote({ x: -400, y: 250 });
  const note = getState().annotations[0];
  actions.updateAnnotation({
    ...note,
    text: "{{ $json.total }}\nReview",
    width: 350,
    height: 200,
    color: "rose",
  });
  const state = getState();
  expect(state.matchesCanvas).toBe(true);
  expect(state.dirty).toBe(true);
  expect(serialize(state)).toEqual(serialize(example()));
  expect(fromDraft(toDraft(state))).toEqual(cleanDraft(state));
  expect(restore(JSON.stringify(cleanDraft(state)))).toEqual(cleanDraft(state));
  expect(canvasBounds(state.nodes, state.annotations).x).toBe(-400);
  actions.removeAnnotation(note.id);
  expect(toDraft(getState()).annotations).toEqual([]);
  actions.undo();
  expect(getState().annotations).toEqual(state.annotations);
});

test("editing a note is grouped and restoring the original text clears the edit", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.addNote({ x: 0, y: 0 });
  const note = getState().annotations[0];
  actions.markSaved("Saved");
  actions.updateAnnotation({ ...note, text: "a" }, "note");
  actions.updateAnnotation({ ...note, text: "ab" }, "note");
  actions.undo();
  expect(getState().annotations).toEqual([note]);
  actions.redo();
  expect(getState().annotations[0].text).toBe("ab");
  actions.updateAnnotation({ ...note, text: "x" }, "note");
  actions.updateAnnotation({ ...note, text: "ab" }, "note");
  actions.undo();
  expect(getState().dirty).toBe(false);
  actions.undo();
  expect(getState().annotations).toEqual([]);
});

test("group handles move just the members in a single undo step and ungroup preserves nodes and edges", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.onNodesChange(
    new NodeChangeset([{ type: "select", id: "trigger", selected: true }]),
  );
  actions.groupSelection();
  const group = getState().annotations[0];
  const before = cleanDraft(getState());
  actions.groupSelection();
  expect(getState().annotations).toHaveLength(1);
  actions.select("");
  actions.selectGroup(group.id);
  expect(
    getState()
      .nodes.filter((n) => n.selected)
      .map((n) => n.id),
  ).toEqual(group.nodeIds);
  actions.moveGroup(group.id, { x: 30, y: 10 });
  actions.moveGroup(group.id, { x: 10, y: 20 });
  actions.finishEdit();
  const moved = getState();
  expect(moved.nodes[0].position).toEqual({ x: 40, y: 134 });
  expect(moved.nodes[2].position).toEqual(before.nodes[2].position);
  expect(moved.matchesCanvas).toBe(true);
  expect(annotationRect(group, moved.nodes).x).toBe(16);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(before);
  actions.removeAnnotation(group.id);
  expect(cleanDraft(getState())).toEqual(example());
  actions.undo();
  expect(cleanDraft(getState())).toEqual(before);
});

test("membership follows auto-layout and removal without dangling references", () => {
  const { getState } = createBuilderStore(example());
  const { actions } = getState();
  actions.selectAll();
  actions.groupSelection();
  const group = getState().annotations[0];
  actions.autoLayout();
  expect(annotationRect(group, getState().nodes).width).toBeGreaterThan(204);
  actions.select("trigger");
  actions.removeSelected();
  expect(getState().annotations[0].nodeIds).not.toContain("trigger");
  actions.undo();
  expect(getState().annotations[0]).toEqual(group);
  actions.selectAll();
  actions.removeSelected();
  expect(getState().annotations).toEqual([]);
  actions.undo();
  expect(getState().annotations[0]).toEqual(group);
});

test("legacy drafts still open and malformed local notes fail safely", () => {
  expect(restore(JSON.stringify(example()))).toEqual(example());
  expect(() =>
    restore(
      JSON.stringify({
        ...example(),
        annotations: [{ type: "note", text: 42 }],
      }),
    ),
  ).toThrow();
});

test("toolbar notes avoid nodes and previous notes in the same column", () => {
  const nodes = [{ position: { x: 0, y: 0 } }];
  const point = { x: 100, y: 44 };
  const first = placeNote(point, nodes, []);
  expect(first.y).toBe(-196);
  expect(
    placeNote(point, nodes, [
      { type: "note", ...first, width: 264, height: 172 },
    ]).y,
  ).toBe(112);
});
