import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ExpressionEditor,
  mapField,
  mappingSnapshot,
  outputFields,
  previewExpression,
  referenceOptions,
} from "../src";

const references = referenceOptions("price", {
  nodes: ["start", "sibling", "price"].map((id) => ({
    id,
    data: { label: id },
  })),
  edges: [{ source: "start", target: "price" }],
});
test("editor renders from public props without a store, router or API", () => {
  const html = renderToStaticMarkup(
    createElement(ExpressionEditor, {
      nodeId: "price",
      references,
      data: { source: "{}" },
      sourceKey: "sample",
      value: "{{ $json.price }}",
      change: () => {},
      finishEdit: () => {},
    }),
  );
  expect(html).toContain("Expand editor");
  expect(html).toContain("Map fields");
  expect(references.ancestors).toEqual(["start"]);
});
test("both editors can map nested samples while rejecting sibling references", () => {
  const input = '{"item":{"price":9}}';
  const snapshot = mappingSnapshot("price", input);
  const path = outputFields(snapshot, [], "$json.item", "", 0).fields[0].path;
  const result = mapField("", path, references.ancestors);
  expect(
    previewExpression(result.text, "price", references.ancestors, input).text,
  ).toBe("9");
  expect(
    mapField("", '$node["sibling"].json', references.ancestors).error,
  ).toBeDefined();
});
