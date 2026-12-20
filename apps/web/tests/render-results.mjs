import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createBuilderStore } from "../app/builder/builder-store";
import { Results } from "../app/builder/Results";
import { BuilderStoreContext } from "../app/builder/useBuilderStore";
import { QueryProvider } from "../components/QueryProvider";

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
