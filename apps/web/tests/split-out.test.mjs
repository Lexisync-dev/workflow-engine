import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SplitOutPreview } from "../features/workflow-builder/inspector/SplitOutPreview";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Split Out previews fields, empty collections and nested expression results", () => {
  const start = tile("manual", "start", 0, 0);
  start.data.config.json = '{"items":[],"body":{"orders":[1,2,3,4]}}';
  const node = tile("splitOut", "split", 300, 0);
  const graph = {
    name: "Orders",
    nodes: [start, node],
    edges: [wire("start", "split")],
  };
  const store = createBuilderStore(graph);
  const render = () =>
    renderToStaticMarkup(
      createElement(
        BuilderStoreContext.Provider,
        { value: store },
        createElement(SplitOutPreview, { node, graph }),
      ),
    );
  expect(render()).toContain("empty collection");
  node.data.config.value = "missing";
  expect(render()).toContain("array field is missing");
  node.data.config = {
    valueMode: "expression",
    value: "{{ $json.body.orders }}",
  };
  expect(render()).toContain("4 items");
  expect(render()).toContain("Showing the first 3 items");
});
