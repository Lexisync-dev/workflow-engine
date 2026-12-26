import { expect, test } from "bun:test";
import { connectionIssue } from "@workflow/contracts";
import { splitOut } from "@workflow/items";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppendPreview } from "../features/workflow-builder/inspector/AppendPreview";
import {
  appendPreview,
  collectionInput,
} from "../features/workflow-builder/inspector/collection-preview";
import {
  serialize,
  tile,
  wire,
} from "../features/workflow-builder/model/graph";
import { createBuilderStore } from "../features/workflow-builder/stores/builder-store";
import { BuilderStoreContext } from "../features/workflow-builder/stores/useBuilderStore";

test("Append previews shared upstream branches in the configured order and respects recorded outputs", () => {
  const nodes = ["manual", "splitOut", "limit", "limit", "append", "sort"].map(
    (kind, i) => tile(kind, String(i), i * 300, 0),
  );
  const [start, , first, last, node, sort] = nodes;
  const source = '{"items":[10,20,30]}';
  start.data.config.json = source;
  last.data.config.position = "last";
  const graph = {
    name: "Bookends",
    nodes,
    edges: [
      wire("0", "1"),
      wire("1", "2"),
      wire("1", "3"),
      wire("3", "4"),
      wire("4", "5"),
    ],
  };
  const edge = { source: "2", sourcePort: "out", target: "4" };
  expect(connectionIssue(serialize(graph), edge)).toBeUndefined();
  graph.edges.push(wire("2", "4"));
  expect(connectionIssue(serialize(graph), edge)).toMatch(/already/);
  expect(connectionIssue(serialize(graph), { ...edge, target: "5" })).toMatch(
    /Merge/,
  );
  const props = { node, graph };
  expect(appendPreview(props, { source })).toEqual(splitOut([10, 30]));
  node.data.config.order = "desc";
  expect(collectionInput({ node: sort, graph }, { source })).toEqual(
    splitOut([30, 10]),
  );
  const snapshot = { outputs: new Map([[node.id, splitOut([99])]]) };
  expect(appendPreview(props, { snapshot })).toEqual(splitOut([99]));
  first.data.label = "First row";
  last.data.label = "Last row";
  const html = renderToStaticMarkup(
    createElement(
      BuilderStoreContext.Provider,
      { value: createBuilderStore(graph) },
      createElement(AppendPreview, props),
    ),
  );
  expect(html).toContain("2 items");
  expect(html.indexOf("Last row")).toBeLessThan(html.indexOf("First row"));
});
