import { expect, test } from "bun:test";
import { definitions, validateNode } from "@workflow/node-definitions";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Inspector } from "../features/workflow-builder/inspector/Nodes";
import {
  cleanDraft,
  example,
  fromDraft,
  restore,
  serialize,
  toDraft,
} from "../features/workflow-builder/model/graph";
import { orderStarter } from "../features/workflow-builder/model/order-starter";
import { Palette } from "../features/workflow-builder/nodes/Palette";
import { renderResults } from "./render-results";

test("palette, inspector and execution panel render with the example", () => {
  const { nodes } = example();
  const html = renderToStaticMarkup(createElement(Palette, { drag: {} }));
  expect(html.match(/aria-label="Add /g)).toHaveLength(
    Object.keys(definitions).length,
  );
  expect(html).toContain("Add Split Out");
  expect(html).toContain("Add Filter");
  expect(html).toContain("Add Sort");
  expect(html).toContain("Add Limit");
  expect(html).toContain("Add Remove Duplicates");
  expect(html).toContain("Add Aggregate");
  for (const name of ["Group By", "Flatten", "Date &amp; Time", "Text"])
    expect(html).toContain(`Add ${name}`);
  expect(html).toContain("Add Loop Over Items");
  expect(html).toContain("Add Append Collections");
  expect(html).toContain("Add Join");
  expect(html).toContain("Add Switch");
  expect(html).toContain("Add Schedule Trigger");
  expect(html).toContain("Add Webhook Trigger");
  expect(html).toContain("Add HTTP Request");
  expect(
    renderToStaticMarkup(createElement(Inspector, { node: nodes[1] })),
  ).toContain("Check total");
  expect(renderResults({ nodes })).toContain("No results yet");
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

test("database drafts round-trip positions, labels, branch ports and legacy settings", () => {
  const draft = example();
  draft.nodes[1].position = { x: 12.5, y: -81 };
  draft.nodes[1].data.label = "Branch";
  delete draft.nodes[1].data.config.valueMode;
  const body = toDraft(draft);
  expect(body.nodes[1].x).toBe(12.5);
  expect(body.nodes[1].label).toBe("Branch");
  expect(fromDraft(body)).toEqual(draft);
});

test("queued worker results offer retry on the existing delivery", () => {
  const html = renderResults({
    result: { status: "queued", durationMs: 15, attempts: [], output: null },
    runId: "abababab-1111-4111-8111-111111111111",
    retry: () => {},
    nodes: [],
  });
  expect(html).toContain("Run abababab");
  expect(html).toContain("Retry delivery");
  expect(html).toContain("Waiting for a worker");
});

test("order starter is a fresh, persistable graph with all three branch pairs wired", () => {
  const draft = orderStarter();
  const body = toDraft(draft);
  expect(fromDraft(body)).toEqual(draft);
  expect(restore(JSON.stringify(draft))).toEqual(draft);
  for (const node of body.nodes) validateNode(node, false);
  const conditions = body.nodes.filter((n) => n.kind === "condition");
  expect(conditions).toHaveLength(3);
  for (const condition of conditions) {
    const branches = body.edges.filter((edge) => edge.source === condition.id);
    expect(branches.map((edge) => edge.sourcePort).sort()).toEqual([
      "no",
      "yes",
    ]);
    for (const edge of branches) {
      expect(body.edges).toContainEqual({
        source: edge.target,
        target: "combine",
        sourcePort: "out",
      });
    }
  }
  draft.nodes[0].data.config.json = "{}";
  expect(JSON.parse(orderStarter().nodes[0].data.config.json)).toMatchObject({
    unitCents: 3200,
    quantity: 4,
    giftWrap: true,
  });
});

test("the palette shows each operation's custom symbol in its catalog color", async () => {
  const { definitions } = await import("@workflow/node-definitions");
  const html = renderToStaticMarkup(createElement(Palette, { drag: {} }));
  for (const { type, color } of Object.values(definitions)) {
    expect(html).toContain(`data-kind="${type}"`);
    expect(html).toContain(`fill="${color}"`);
  }
});

test("node captions identify expressions and fields without displaying values or trigger payloads", async () => {
  const { NodeCaption } = await import(
    "../features/workflow-builder/canvas/Canvas"
  );
  const caption = (data) =>
    renderToStaticMarkup(createElement(NodeCaption, { data }));
  const data = {
    kind: "set",
    label: "Prepare order",
    config: { field: "subtotal", valueMode: "expression", value: "private" },
  };
  const html = caption(data);
  expect(html).toContain("Prepare order");
  expect(html).toContain("subtotal");
  expect(html).toContain("ƒx");
  expect(html).not.toContain("private");
  expect(
    caption({ ...data, config: { field: "subtotal", value: "private" } }),
  ).not.toContain("ƒx");
  const trigger = caption({
    kind: "manual",
    label: "",
    config: { json: "private" },
  });
  expect(trigger).toContain("Manual trigger");
  expect(trigger).not.toContain("private");
});
