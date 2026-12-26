import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryProvider } from "../components/providers/QueryProvider";
import { Results } from "../features/workflow-builder/execution-panel/Results";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

export function renderResults({ nodes = [], view = "results", ...props }) {
  const store = createBuilderStore({ name: "Test", nodes, edges: [] }, view);
  return renderToStaticMarkup(
    createElement(
      QueryProvider,
      null,
      createElement(
        BuilderStoreContext.Provider,
        { value: store },
        createElement(Results, props),
      ),
    ),
  );
}
