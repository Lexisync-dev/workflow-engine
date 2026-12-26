import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AggregateSettings } from "../features/workflow-builder/inspector/AggregateSettings";
import { collectionInput } from "../features/workflow-builder/inspector/collection-preview";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Aggregate shows grouped metrics and supplies summary fields to downstream previews", () => {
  const nodes = ["manual", "splitOut", "filter", "aggregate", "sort"].map(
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
        createElement(AggregateSettings, { node, graph }),
      ),
    );
  expect(render()).toContain("2 in · 1 out");
  node.data.config = {
    groupBy: "customer.id",
    metrics: JSON.stringify([
      { id: "m", name: "revenue", operation: "sum", field: "total" },
    ]),
  };
  expect(render()).toContain("400");
  expect(
    collectionInput({ node: nodes[4], graph }, { source: sample }),
  ).toEqual({
    count: 1,
    items: [{ index: 0, json: { group: 7, revenue: 400 } }],
  });
  node.data.config.groupBy = "missing";
  expect(render()).toContain("Expected a scalar group key");
});
