import { expect, test } from "bun:test";
import { ReactFlowProvider } from "@xyflow/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Canvas } from "../features/workflow-builder/canvas/Canvas";
import { example } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";
import { validateCanvas } from "../features/workflow-builder/validation/validation";

test("canvas zoom offers named controls and reports the current scale", () => {
  const draft = example();
  const canvas = createElement(Canvas, {
    nodes: draft.nodes,
    edges: draft.edges,
    routes: new Map(),
    states: new Map(),
    validation: validateCanvas(draft.nodes, draft.edges),
  });
  const html = renderToStaticMarkup(
    createElement(
      BuilderStoreContext.Provider,
      { value: createBuilderStore(draft) },
      createElement(ReactFlowProvider, null, canvas),
    ),
  );
  for (const label of [
    "Zoom out",
    "Zoom options, 100%",
    "Zoom in",
    "Fit workflow",
  ])
    expect(html).toContain(`aria-label="${label}"`);
  expect(html).toContain('aria-haspopup="menu"');
});
