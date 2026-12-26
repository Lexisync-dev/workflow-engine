import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryProvider } from "../components/QueryProvider";
import { createBuilderStore } from "../features/workflow-builder/builder-store";
import { Results } from "../features/workflow-builder/Results";
import { BuilderStoreContext } from "../features/workflow-builder/useBuilderStore";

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
