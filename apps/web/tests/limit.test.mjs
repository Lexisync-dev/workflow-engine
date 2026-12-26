import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { collectionInput } from "../features/workflow-builder/inspector/collection-preview";
import { LimitPreview } from "../features/workflow-builder/inspector/LimitPreview";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Limit previews a sorted sample, including an empty result for downstream filters", () => {
  const nodes = ["manual", "splitOut", "sort", "limit", "filter"].map(
    (kind, i) => tile(kind, kind, 300 * i, 0),
  );
  const sample = '{"items":[{"total":150},{"total":40},{"total":250}]}';
  nodes[0].data.config.json = sample;
  const graph = {
    name: "Orders",
    nodes,
    edges: nodes.slice(1).map((n, i) => wire(nodes[i].id, n.id)),
  };
  const store = createBuilderStore(graph);
  const node = nodes[3];
  const render = () =>
    renderToStaticMarkup(
      createElement(
        BuilderStoreContext.Provider,
        { value: store },
        createElement(LimitPreview, { node, graph }),
      ),
    );
  expect(render()).toContain("1 kept · 2 excluded");
  expect(render()).toContain("250");
  node.data.config = { position: "last", count: "2" };
  const downstream = () =>
    collectionInput({ graph, node: nodes[4] }, { source: sample });
  expect(downstream().items.map((item) => item.index)).toEqual([0, 1]);
  node.data.config.count = "0";
  expect(render()).toContain("empty collection");
  expect(downstream().items).toEqual([]);
  node.data.config.count = "-1";
  expect(render()).toContain("Enter a whole number");
});
