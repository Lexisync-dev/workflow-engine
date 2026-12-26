import { expect, test } from "bun:test";
import { switchRules } from "@workflow/node-definitions";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tileHeight } from "../features/workflow-builder/canvas/alignment";
import { layoutWorkflow } from "../features/workflow-builder/canvas/auto-layout";
import { planDrop } from "../features/workflow-builder/canvas/palette-drop";
import { SwitchRules } from "../features/workflow-builder/inspector/SwitchRules";
import {
  duplicateGroup,
  fromDraft,
  tile,
  toDraft,
  wire,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

function fixture() {
  const start = tile("manual", "start", 0, 0);
  start.data.config.json = '{"status":"paid"}';
  const router = tile("switch", "route", 300, 0);
  const [a, b] = switchRules(router.data.config.rules);
  router.data.config.rules = JSON.stringify([{ ...a, id: "case_custom" }, b]);
  return {
    name: "Routes",
    nodes: [
      start,
      router,
      tile("output", "paid", 600, 0),
      tile("output", "pending", 600, 150),
    ],
    edges: [
      wire("start", "route"),
      wire("route", "paid", "case_custom"),
      wire("route", "pending", "case_pending"),
    ],
  };
}
test("configured ports survive serialization, copy and ordering, deletion undoes with its wires", () => {
  const draft = fixture();
  const store = createBuilderStore(draft);
  const { actions } = store.getState();
  actions.select("route");
  const data = draft.nodes[1].data;
  const [paid, pending] = switchRules(data.config.rules);
  const update = (rules) =>
    actions.updateSelected({
      ...data,
      config: { ...data.config, rules: JSON.stringify(rules) },
    });
  update([pending, { ...paid, label: "Complete" }]);
  const edited = store.getState();
  expect(edited.edges).toEqual(draft.edges);
  expect(validateCanvas(edited.nodes, edited.edges).valid).toBe(true);
  expect(fromDraft(toDraft(edited)).edges).toEqual(draft.edges);
  expect(duplicateGroup(edited, edited.nodes).edges[1].sourceHandle).toBe(
    "case_custom",
  );
  const ordered = layoutWorkflow(edited);
  expect(ordered.find((n) => n.id === "pending").position.y).toBeLessThan(
    ordered.find((n) => n.id === "paid").position.y,
  );
  update([pending]);
  expect(store.getState().edges).toEqual([draft.edges[0], draft.edges[2]]);
  expect(validateCanvas(store.getState().nodes, draft.edges).canSave).toBe(
    false,
  );
  actions.undo();
  expect(store.getState().edges).toEqual(draft.edges);
  expect(store.getState().nodes[1].data.config.rules).toContain("Complete");
  actions.redo();
  expect(store.getState().edges).toHaveLength(2);
  expect(planDrop(draft, "switch", draft.edges[0].id).type).toBe("choose");
});
test("rule preview highlights the route selected by the current sample", () => {
  const graph = fixture(),
    store = createBuilderStore(graph);
  const render = () =>
    renderToStaticMarkup(
      createElement(
        BuilderStoreContext.Provider,
        { value: store },
        createElement(SwitchRules, { node: graph.nodes[1], graph }),
      ),
    );
  expect(render()).toContain("Edit sample JSON");
  expect(render()).toContain("Sample input → Paid");
  graph.nodes[0].data.config.json = '{"status":"other"}';
  expect(render()).toContain("Sample input → Fallback");
});

test("tall switches reserve enough space when copied before React Flow measures them", () => {
  const node = fixture().nodes[1];
  const [rule] = switchRules(node.data.config.rules);
  node.data.config.rules = JSON.stringify(
    Array.from({ length: 8 }, (_, i) => ({
      ...rule,
      id: `case_${i}`,
      label: `Branch ${i}`,
    })),
  );
  const copy = duplicateGroup({ nodes: [node], edges: [] }, [node]).nodes[0];
  expect(tileHeight(node)).toBe(252);
  expect(copy.position.y).toBeGreaterThan(node.position.y + tileHeight(node));
});
