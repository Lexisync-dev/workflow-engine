import { expect, test } from "bun:test";
import { NodeChangeset } from "@xyflow/react";
import {
  cleanDraft,
  example,
  selectedGroup,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { shortcut } from "../features/workflow-builder/toolbar/shortcuts";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

function workspace(draft = example()) {
  const { getState } = createBuilderStore(draft);
  const { actions } = getState();
  const select = (selected, ...ids) =>
    actions.onNodesChange(
      new NodeChangeset(ids.map((id) => ({ type: "select", id, selected }))),
    );
  const group = () => selectedGroup(getState());
  return { actions, select, group, getState };
}

test("modifier selections and select all do not edit the draft or leave a single inspector target", () => {
  const { actions, select, group, getState } = workspace();
  select(true, "priority");
  expect(group().nodes.map((n) => n.id)).toEqual(["check", "priority"]);
  expect(getState().selected).toBe("");
  select(false, "check");
  expect(getState().selected).toBe("priority");
  expect(shortcut({ key: "a", metaKey: true })).toBe("selectAll");
  actions.selectAll();
  expect(group().nodes).toHaveLength(4);
  expect(cleanDraft(getState())).toEqual(example());
  actions.select("");
  expect(group().nodes).toHaveLength(0);
  expect(getState()).toMatchObject({ dirty: false, canUndo: false });
});

test("dragging several nodes updates all positions in one reversible layout edit", () => {
  const { actions, select, group, getState } = workspace();
  select(true, "priority", "standard");
  const before = group();
  function drag(dx, dragging) {
    actions.onNodesChange(
      new NodeChangeset(
        before.nodes.map(({ id, position }) => ({
          id,
          type: "position",
          dragging,
          position: { x: position.x + dx, y: position.y + 10 },
        })),
      ),
    );
  }
  drag(10, true);
  drag(64, true);
  drag(64, false);
  const moved = cleanDraft(getState());
  expect(group().nodes.map((n) => n.position.x)).toEqual(
    before.nodes.map((n) => n.position.x + 64),
  );
  expect(moved.edges).toEqual(example().edges);
  expect(getState().matchesCanvas).toBe(true);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(example());
  expect(getState().canUndo).toBe(false);
  expect(group().nodes).toHaveLength(3);
  actions.redo();
  expect(cleanDraft(getState())).toEqual(moved);
});

test("paste clones branch ports, layout and internal expressions without external wires", () => {
  const draft = example();
  draft.nodes.push(tile("merge", "join", 840, 100));
  draft.edges.push(wire("priority", "join"), wire("standard", "join"));
  Object.assign(draft.nodes[2].data.config, {
    valueMode: "expression",
    value: "{{ $node['check'].json.x }} {{ $node[\"trigger\"].json.y }}",
  });
  const { actions, select, group, getState } = workspace(draft);
  select(true, "priority", "standard", "join");
  const original = group();
  actions.copy();
  actions.select("trigger");
  expect(actions.paste()).toBe(true);
  const { nodes, edges } = group();
  const [check, priority, standard, join] = nodes;
  expect(edges).toEqual([
    wire(check.id, priority.id, "yes"),
    wire(check.id, standard.id, "no"),
    wire(priority.id, join.id),
    wire(standard.id, join.id),
  ]);
  expect(priority.data.config.value).toBe(
    `{{ $node['${check.id}'].json.x }} {{ $node["trigger"].json.y }}`,
  );
  expect(getState().edges).toHaveLength(draft.edges.length + 4);
  const offsets = nodes.map(
    (n, i) => n.position.y - original.nodes[i].position.y,
  );
  expect(new Set(offsets).size).toBe(1);
  expect(nodes.map((n) => n.position.x)).toEqual(
    original.nodes.map((n) => n.position.x),
  );
  expect(actions.connect("trigger", check.id, "out")).toBe(true);
  expect(validateCanvas(getState().nodes, getState().edges).issues).toEqual([]);
  actions.paste();
  expect(group().nodes[0].position.y).toBeGreaterThan(check.position.y);
  expect(new Set(getState().nodes.map((n) => n.id)).size).toBe(13);
  actions.undo();
  expect(group().nodes[0].id).toBe(check.id);
});

test("cut and delete remove incident wires only and undo restores the full selection", () => {
  const { actions, select, group, getState } = workspace();
  actions.select("priority");
  select(true, "standard");
  actions.removeSelected();
  expect(getState().edges).toEqual([wire("trigger", "check")]);
  actions.undo();
  expect(cleanDraft(getState())).toEqual(example());
  expect(group().nodes).toHaveLength(2);
  select(true, "check");
  actions.cut();
  expect(getState().edges).toEqual([]);
  expect(actions.paste()).toBe(true);
  expect(group().edges).toHaveLength(2);
  actions.undo();
  actions.undo();
  expect(cleanDraft(getState())).toEqual(example());
  expect(group().nodes).toHaveLength(3);
});

test("groups respect the trigger and capacity limits without partial insertions", () => {
  const { actions, select, getState } = workspace();
  actions.selectAll();
  actions.copy();
  const before = getState();
  expect(actions.paste()).toBe(false);
  expect(actions.duplicate()).toBe(false);
  expect(getState()).toBe(before);
  select(false, "trigger");
  expect(actions.duplicate()).toBe(true);
  actions.copy();
  while (getState().nodes.length < 38)
    actions.addNode(tile("output", `out${getState().nodes.length}`, 0, 0));
  const full = getState();
  expect(actions.paste()).toBe(false);
  expect(getState()).toBe(full);
});

test("edge capacity rejects the entire group even with room for nodes", () => {
  const draft = example();
  const merges = Array.from({ length: 13 }, (_, i) =>
    tile("merge", `m${i}`, 0, 0),
  );
  draft.nodes.push(...merges);
  for (const [i, node] of merges.entries())
    for (const target of merges.slice(i + 1))
      if (draft.edges.length < 80) draft.edges.push(wire(node.id, target.id));
  const { actions, select, getState } = workspace(draft);
  select(true, "priority");
  const before = getState();
  expect(actions.duplicate()).toBe(false);
  expect(getState()).toBe(before);
});

test("Escape clears node and edge selection without changing graph history", () => {
  const { getState, setState } = createBuilderStore(example());
  const { actions } = getState();
  actions.selectAll();
  setState({
    edges: getState().edges.map((edge) => ({ ...edge, selected: true })),
  });
  expect(shortcut({ key: "Escape" })).toBe("clearSelection");
  expect(shortcut({ key: "Escape", isComposing: true })).toBeUndefined();
  expect(shortcut({ key: "Escape", defaultPrevented: true })).toBeUndefined();
  actions.clearSelection();
  expect(getState().nodes.some((n) => n.selected)).toBe(false);
  expect(getState().edges.some((e) => e.selected)).toBe(false);
  expect(getState()).toMatchObject({
    selected: "",
    dirty: false,
    canUndo: false,
  });
});
