import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { collectionInput } from "../features/workflow-builder/inspector/collection-preview";
import { DuplicatePreview } from "../features/workflow-builder/inspector/DuplicatePreview";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Remove Duplicates previews a sorted sample, field choices, retained and missing rows", () => {
  const nodes = ["manual", "splitOut", "sort", "removeDuplicates", "limit"].map(
    (kind, i) => tile(kind, kind, 300 * i, 0),
  );
  const sample =
    '{"items":[{"total":50,"customer":{"id":1}},{"total":100},{"total":200,"customer":{"id":1}}]}';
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
        createElement(DuplicatePreview, { node, graph }),
      ),
    );
  expect(render()).toContain("3 kept · 0 removed");
  node.data.config = {
    compare: "fields",
    fields: "customer.id",
    keep: "first",
  };
  const html = render();
  expect(html).toContain('value="customer.id"');
  expect(html).toContain("2 kept · 1 removed");
  expect(html).toContain("Removed sample");
  expect(html).toContain("missing fields");
  const indexes = () =>
    collectionInput({ node: nodes[4], graph }, { source: sample }).items.map(
      (i) => i.index,
    );
  expect(indexes()).toEqual([2, 1]);
  node.data.config.keep = "last";
  expect(indexes()).toEqual([1, 0]);
});
