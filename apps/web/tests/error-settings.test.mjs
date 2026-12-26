import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorSettings } from "../features/workflow-builder/integrations/ErrorSettings";
import {
  fromDraft,
  tile,
  toDraft,
  wire,
} from "../features/workflow-builder/model/graph";
import { nodeStatuses } from "../features/workflow-builder/nodes/node-status";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

test("error wiring validates, round trips and undoes with the policy", () => {
  const math = tile("math", "calc", 300, 0);
  math.data.config.onError = "route";
  const nodes = [
    tile("manual", "start", 0, 0),
    math,
    tile("output", "ok", 600, 0),
    tile("stopAndError", "stop", 600, 140),
  ];
  const edges = [
    wire("start", "calc"),
    wire("calc", "ok"),
    wire("calc", "stop", "error"),
  ];
  expect(validateCanvas(nodes, edges).valid).toBe(true);
  expect(
    validateCanvas(nodes, edges.slice(0, 2)).byNode.get("calc"),
  ).toBeDefined();
  const store = createBuilderStore({ name: "Handle", nodes, edges });
  expect(fromDraft(toDraft(store.getState())).edges).toEqual(edges);
  const { actions } = store.getState();
  actions.select("calc");
  actions.updateSelected({
    ...math.data,
    config: { ...math.data.config, onError: "stop" },
  });
  expect(store.getState().edges).toHaveLength(2);
  actions.undo();
  expect(store.getState().edges).toEqual(edges);
  const result = {
    status: "running",
    attempts: [
      {
        nodeKey: "calc",
        status: "succeeded",
        handled: true,
        output: { error: {} },
      },
    ],
  };
  const states = nodeStatuses(nodes, edges, result);
  expect(states.get("calc")).toBe("handled");
  expect(states.get("ok")).toBe("skipped");
  expect(states.get("stop")).toBe("pending");
});
test("only eligible nodes expose retry controls", () => {
  const render = (kind) =>
    renderToStaticMarkup(
      createElement(ErrorSettings, {
        kind,
        config: { retries: "2" },
        change: () => {},
      }),
    );
  expect(render("math")).toContain("Backoff");
  expect(render("httpRequest")).toContain("On failure");
  expect(render("httpRequest")).not.toContain("Retries");
  expect(render("stopAndError")).toBe("");
});
