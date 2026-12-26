import { expect, test } from "bun:test";
import { EdgeChangeset, NodeChangeset } from "@xyflow/react";
import {
  cleanDraft,
  example,
  tile,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";

test("workspaces isolate selection, views, drawers and edits without persisting UI state", () => {
  const draft = example();
  const first = createBuilderStore(draft);
  const second = createBuilderStore(draft);
  const { actions } = first.getState();
  actions.select("trigger");
  actions.setSheet("inspector");
  actions.setView("traces");
  expect(first.getState().dirty).toBe(false);
  actions.rename("Updated");
  expect(cleanDraft(first.getState())).toEqual({ ...draft, name: "Updated" });
  expect(second.getState()).toMatchObject({
    name: draft.name,
    view: "results",
    selected: "check",
    sheet: null,
    dirty: false,
  });
});

test("layout moves keep execution badges while graph changes invalidate them", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  actions.onNodesChange(
    new NodeChangeset([
      { type: "position", id: "check", position: { x: 10, y: 25 } },
    ]),
  );
  expect(store.getState().nodes[1].position).toEqual({ x: 10, y: 25 });
  expect(store.getState()).toMatchObject({ dirty: true, matchesCanvas: true });
  actions.markSaved("Saved");
  actions.updateSelected({
    ...store.getState().nodes[1].data,
    label: "Edited",
  });
  expect(store.getState().nodes[1].data.label).toBe("Edited");
  expect(store.getState()).toMatchObject({ dirty: true, matchesCanvas: false });
  actions.markSaved("Saved");
  expect(store.getState()).toMatchObject({
    dirty: false,
    matchesCanvas: false,
  });
  actions.showExecution();
  expect(store.getState().matchesCanvas).toBe(true);
});

test("adding and deleting a node updates its selection and connections together", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  actions.addNode(tile("output", "done", 100, 100));
  expect(store.getState().selected).toBe("done");
  expect(actions.connect("done", "done", "out")).toBe(false);
  expect(actions.connect("priority", "done", "out")).toBe(true);
  expect(actions.connect("priority", "done", "out")).toBe(false);
  actions.setSheet("inspector");
  actions.removeSelected();
  expect(store.getState()).toMatchObject({
    selected: "",
    sheet: null,
    dirty: true,
  });
  expect(cleanDraft(store.getState())).toEqual(example());
});

test("React Flow removals clear dangling edges and stale selection", () => {
  const store = createBuilderStore(example());
  const { actions, edges } = store.getState();
  actions.onEdgesChange(
    new EdgeChangeset([{ type: "remove", id: edges[0].id }]),
  );
  expect(store.getState().edges).toHaveLength(2);
  expect(store.getState().matchesCanvas).toBe(false);
  actions.onNodesChange(new NodeChangeset([{ type: "remove", id: "check" }]));
  expect(store.getState()).toMatchObject({
    edges: [],
    selected: "",
    dirty: true,
  });
});
test("autosave acknowledges only submitted edits and preserves undo boundaries", () => {
  const store = createBuilderStore(example());
  const { actions } = store.getState();
  actions.rename("First");
  const acknowledge = actions.beginAutosave();
  actions.rename("Second");
  acknowledge("First");
  expect(store.getState()).toMatchObject({ dirty: true, name: "Second" });
  actions.undo();
  expect(store.getState()).toMatchObject({ dirty: false, name: "First" });
  actions.redo();
  const confirm = actions.beginAutosave();
  actions.undo();
  confirm("Second");
  expect(store.getState()).toMatchObject({ dirty: true, name: "First" });
});
