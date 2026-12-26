import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { collectionInput } from "../features/workflow-builder/inspector/collection-preview";
import { LoopSettings } from "../features/workflow-builder/inspector/LoopSettings";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Loop previews filtered batches and supplies transformed values downstream", () => {
  const nodes = ["manual", "splitOut", "filter", "loopOverItems", "sort"].map(
    (kind, i) => tile(kind, kind, 300 * i, 0),
  );
  const sample =
    '{"items":[{"total":150,"customer":{"id":7}},{"total":40},{"total":250,"customer":{"id":7}}]}';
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
        createElement(LoopSettings, { node, graph }),
      ),
    );
  expect(render()).toContain("2 items · 1 batch");
  node.data.config = {
    batchSize: "1",
    steps: JSON.stringify([
      { id: "a", operation: "replace", field: "", value: "{{ $index }}" },
    ]),
  };
  expect(render()).toContain("2 items · 2 batches");
  expect(
    collectionInput({ node: nodes[4], graph }, { source: sample }),
  ).toEqual({
    count: 2,
    items: [
      { index: 0, json: 0 },
      { index: 2, json: 2 },
    ],
  });
  node.data.config.batchSize = "0";
  expect(render()).toContain("Enter a batch size");
});
