import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { collectionInput } from "../features/workflow-builder/inspector/collection-preview";
import { SortRules } from "../features/workflow-builder/inspector/SortRules";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Sort previews the filtered collection and preserves recorded inputs after edits", () => {
  const start = tile("manual", "start", 0, 0);
  const sample =
    '{"items":[{"total":110},{"total":40},{"total":250,"order":{"paid":true}}]}';
  start.data.config.json = sample;
  const node = tile("sort", "sort", 900, 0);
  const graph = {
    name: "Orders",
    nodes: [
      start,
      tile("splitOut", "split", 300, 0),
      tile("filter", "filter", 600, 0),
      node,
    ],
    edges: [
      wire("start", "split"),
      wire("split", "filter"),
      wire("filter", "sort"),
    ],
  };
  const store = createBuilderStore(graph);
  const props = { node, graph };
  const html = renderToStaticMarkup(
    createElement(
      BuilderStoreContext.Provider,
      { value: store },
      createElement(SortRules, props),
    ),
  );
  expect(html).toContain("2 items");
  expect(html).toContain("order.paid");
  expect(html).toContain("Before");
  expect(html).toContain("After");
  expect(html).toMatch(/#0.*110.*#2.*250/);
  const recorded = { count: 1, items: [{ index: 7, json: { total: 12 } }] };
  const snapshot = { inputs: new Map([["sort", recorded]]) };
  expect(collectionInput(props, { source: snapshot, snapshot })).toEqual(
    recorded,
  );
  const downstream = tile("filter", "next", 1200, 0);
  graph.nodes.push(downstream);
  graph.edges.push(wire("sort", "next"));
  expect(
    collectionInput({ graph, node: downstream }, { source: sample }).items.map(
      (i) => i.index,
    ),
  ).toEqual([2, 0]);
});
