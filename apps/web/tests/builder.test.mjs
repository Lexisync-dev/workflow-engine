import { expect, test } from "bun:test";
import { validateNode } from "@workflow/node-definitions";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanDraft, example, restore, serialize } from "../app/builder/graph";
import { Inspector, Palette } from "../app/builder/Nodes";
import { Results } from "../app/builder/Results";

test("palette, inspector and execution panel render with the example", () => {
  const { nodes } = example();
  const html = renderToStaticMarkup(createElement(Palette));
  expect(html.match(/aria-label="Add /g)).toHaveLength(6);
  expect(
    renderToStaticMarkup(createElement(Inspector, { node: nodes[1] })),
  ).toContain("Check total");
  expect(renderToStaticMarkup(createElement(Results, { nodes }))).toContain(
    "No results yet",
  );
});

test("preview uses valid node configs and preserves both condition ports", () => {
  const graph = serialize(example());
  for (const node of graph.nodes) validateNode(node, false);
  expect(graph.edges.map((e) => e.sourcePort)).toEqual(["out", "yes", "no"]);
  expect(Object.keys(graph.nodes[0])).toEqual(["id", "kind", "config"]);
});

test("local drafts keep edits and positions without canvas state", () => {
  const draft = example();
  draft.nodes[0].position.x = 52;
  draft.nodes[1].data.config.value = "100";
  draft.nodes[1].data.label = "Rule";
  draft.name = "Edited";
  const stored = cleanDraft({
    ...draft,
    nodes: draft.nodes.map((n) => ({
      ...n,
      selected: true,
      measured: { width: 200 },
    })),
    edges: draft.edges.map((e) => ({ ...e, selected: true })),
  });
  expect(restore(JSON.stringify(stored))).toEqual(draft);
  expect(example().nodes[1].data.config.value).toBe("150");
});

test("reject malformed drafts, duplicate nodes and dangling connections", () => {
  expect(() => restore("invalid")).toThrow();
  const draft = example();
  draft.nodes.push(draft.nodes[0]);
  expect(() => restore(JSON.stringify(draft))).toThrow();
  draft.nodes.splice(-2);
  expect(() => restore(JSON.stringify(draft))).toThrow();
});
