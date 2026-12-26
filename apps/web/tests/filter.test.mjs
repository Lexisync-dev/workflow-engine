import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FilterRules } from "../features/workflow-builder/inspector/FilterRules";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Filter suggests nested fields and previews kept and excluded items from Split Out", () => {
  const start = tile("manual", "start", 0, 0);
  start.data.config.json =
    '{"items":[{"total":150,"order":{"paid":true}},{"total":40}]}';
  const node = tile("filter", "filter", 600, 0);
  const graph = {
    name: "Orders",
    nodes: [start, tile("splitOut", "split", 300, 0), node],
    edges: [wire("start", "split"), wire("split", "filter")],
  };
  const store = createBuilderStore(graph);
  const render = () =>
    renderToStaticMarkup(
      createElement(
        BuilderStoreContext.Provider,
        { value: store },
        createElement(FilterRules, { node, graph }),
      ),
    );
  expect(render()).toContain("1 kept · 1 excluded");
  expect(render()).toContain("order.paid");
  expect(render()).toContain("Excluded sample");
  node.data.config.rules = JSON.stringify([
    { id: "a", field: "{{ $index }}", operator: "gte", value: "0" },
  ]);
  expect(render()).toContain("2 kept · 0 excluded");
});
