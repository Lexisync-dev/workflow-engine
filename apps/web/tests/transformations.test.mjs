import { expect, test } from "bun:test";
import { splitOut } from "@workflow/items";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  collectionInput,
  transformInput,
} from "../features/workflow-builder/inspector/collection-preview";
import { SplitOutPreview } from "../features/workflow-builder/inspector/SplitOutPreview";
import { TransformSettings } from "../features/workflow-builder/inspector/TransformSettings";
import { tile, wire } from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

function fixture(kinds, sample) {
  const nodes = kinds.map((kind, i) => tile(kind, kind, i * 300, 0));
  const source = JSON.stringify(sample);
  nodes[0].data.config.json = source;
  const graph = {
    name: "Transform",
    nodes,
    edges: nodes.slice(1).map((n, i) => wire(nodes[i].id, n.id)),
  };
  const render = (node) =>
    renderToStaticMarkup(
      createElement(
        BuilderStoreContext.Provider,
        { value: createBuilderStore(graph) },
        createElement(
          node.id === "splitOut" ? SplitOutPreview : TransformSettings,
          { node, graph, kind: node.data.kind },
        ),
      ),
    );
  return { source, nodes, graph, render };
}
test("Inspectors compose typed transformations, suggest fields and preserve snapshot inputs", () => {
  const { source, nodes, graph, render } = fixture(
    ["manual", "splitOut", "text", "dateTime", "groupBy", "flatten", "limit"],
    {
      items: [
        { customer: " Ada ", date: "2024-02-29" },
        { customer: "Ada", date: "2024-02-28" },
      ],
    },
  );
  const [, , text, date, group, flatten, limit] = nodes;
  text.data.config.field = "customer";
  text.data.config.output = "customer";
  expect(render(text)).toContain("2 in · 2 out");
  expect(render(date)).toContain("2024-02-29T00:00:00.000Z");
  expect(render(group)).toContain("2 in · 1 group");
  expect(render(group)).toContain('value="date"');
  expect(render(flatten)).toContain("1 in · 2 out");
  expect(
    collectionInput({ node: limit, graph }, { source }).items[0].json.customer,
  ).toBe("Ada");
  const recorded = splitOut([{ customer: "Bea" }]);
  const snapshot = { inputs: new Map([[group.id, recorded]]) };
  expect(
    transformInput({ node: group, graph }, { source: snapshot, snapshot }),
  ).toEqual(recorded);
  group.data.config.maxSize = "1";
  expect(render(group)).toContain("Group exceeds the limit of 1 row");
});
test("Object Text feeds Split Out with live field previews", () => {
  const { nodes, graph, source, render } = fixture(
    ["manual", "text", "splitOut", "limit"],
    { text: "A,B,C" },
  );
  const [, text, split, limit] = nodes;
  Object.assign(text.data.config, {
    scope: "object",
    operation: "split",
    output: "items",
  });
  expect(render(text)).toContain("Search text or delimiter");
  expect(render(text)).not.toContain("Replacement");
  expect(render(split)).toContain("3 items");
  expect(collectionInput({ node: limit, graph }, { source })).toEqual(
    splitOut(["A", "B", "C"]),
  );
});
